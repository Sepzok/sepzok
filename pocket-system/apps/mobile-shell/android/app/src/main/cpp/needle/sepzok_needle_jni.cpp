#include <jni.h>
#include <android/log.h>
#include <cstdint>
#include <fstream>
#include <string>
#include <vector>

#include "needle.h"

#define POCKET_NEEDLE_LOGI(...) __android_log_print(ANDROID_LOG_INFO, "sepzok_needle", __VA_ARGS__)
#define POCKET_NEEDLE_LOGE(...) __android_log_print(ANDROID_LOG_ERROR, "sepzok_needle", __VA_ARGS__)

namespace {

std::string g_last_error;

/** JNI NewStringUTF aborts on invalid modified-UTF-8. Model pieces often are. */
std::u16string utf8_to_utf16_lossy(const std::string & in) {
    std::u16string out;
    out.reserve(in.size());
    const unsigned char * p = reinterpret_cast<const unsigned char *>(in.data());
    const unsigned char * end = p + in.size();
    while (p < end) {
        const unsigned char c = *p;
        uint32_t cp = 0;
        int need = 0;
        if (c <= 0x7F) {
            cp = c;
            need = 1;
        } else if ((c & 0xE0) == 0xC0 && c >= 0xC2) {
            cp = c & 0x1F;
            need = 2;
        } else if ((c & 0xF0) == 0xE0) {
            cp = c & 0x0F;
            need = 3;
        } else if ((c & 0xF8) == 0xF0 && c <= 0xF4) {
            cp = c & 0x07;
            need = 4;
        } else {
            out.push_back(0xFFFD);
            ++p;
            continue;
        }
        if (p + need > end) {
            out.push_back(0xFFFD);
            break;
        }
        bool ok = true;
        for (int i = 1; i < need; ++i) {
            if ((p[i] & 0xC0) != 0x80) {
                ok = false;
                break;
            }
            cp = (cp << 6) | (p[i] & 0x3F);
        }
        if (!ok || (need == 3 && (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF))) ||
            (need == 4 && (cp < 0x10000 || cp > 0x10FFFF)) ||
            (need == 2 && cp < 0x80)) {
            out.push_back(0xFFFD);
            ++p;
            continue;
        }
        p += need;
        if (cp <= 0xFFFF) {
            out.push_back(static_cast<char16_t>(cp));
        } else {
            cp -= 0x10000;
            out.push_back(static_cast<char16_t>(0xD800 + (cp >> 10)));
            out.push_back(static_cast<char16_t>(0xDC00 + (cp & 0x3FF)));
        }
    }
    return out;
}

jstring new_jstring(JNIEnv * env, const std::string & s) {
    if (!env) return nullptr;
    if (s.empty()) return env->NewStringUTF("");
    const std::u16string u16 = utf8_to_utf16_lossy(s);
    return env->NewString(reinterpret_cast<const jchar *>(u16.data()), (jsize) u16.size());
}

std::string jstringToUtf8(JNIEnv *env, jstring js) {
    if (!js) return "";
    const char *chars = env->GetStringUTFChars(js, nullptr);
    if (!chars) return "";
    std::string out(chars);
    env->ReleaseStringUTFChars(js, chars);
    return out;
}

bool readAll(const std::string &path, std::vector<unsigned char> *out) {
    std::ifstream in(path, std::ios::binary);
    if (!in) return false;
    in.seekg(0, std::ios::end);
    const auto size = static_cast<std::streamoff>(in.tellg());
    if (size <= 0) return false;
    in.seekg(0, std::ios::beg);
    out->resize(static_cast<size_t>(size));
    in.read(reinterpret_cast<char *>(out->data()), size);
    return in.good() || in.eof();
}

}  // namespace

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_llm_NeedleBackend_nativeLoad(
    JNIEnv *env,
    jobject /* thiz */,
    jstring cactPath,
    jstring /* toolsJson */) {
    const std::string path = jstringToUtf8(env, cactPath);
    std::vector<unsigned char> bytes;
    g_last_error.clear();
    if (!readAll(path, &bytes)) {
        g_last_error = "read_cact path=" + path;
        POCKET_NEEDLE_LOGE("%s", g_last_error.c_str());
        return env->NewStringUTF("read_cact");
    }
    const int loaded = needle_load(bytes.data(), static_cast<unsigned long long>(bytes.size()));
    if (loaded != 0) {
        g_last_error = "needle_load rc=" + std::to_string(loaded);
        POCKET_NEEDLE_LOGE("%s", g_last_error.c_str());
        return env->NewStringUTF("needle_load");
    }
    POCKET_NEEDLE_LOGI("needle_load ok bytes=%zu", bytes.size());
    return env->NewStringUTF("");
}

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_llm_NeedleBackend_nativeLastLoadError(JNIEnv *env, jobject) {
    return new_jstring(env, g_last_error);
}

extern "C" JNIEXPORT jboolean JNICALL
Java_app_sepzok_runtime_llm_NeedleBackend_nativeInit(
    JNIEnv *env,
    jobject /* thiz */,
    jstring toolsJson) {
    const std::string tools = jstringToUtf8(env, toolsJson);
    const int rc = needle_init("", tools.c_str(), nullptr);
    if (rc != 0) {
        POCKET_NEEDLE_LOGE("needle_init rc=%d", rc);
        return JNI_FALSE;
    }
    return JNI_TRUE;
}

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_llm_NeedleBackend_nativeComplete(
    JNIEnv *env,
    jobject /* thiz */,
    jstring input,
    jint maxTokens) {
    const std::string query = jstringToUtf8(env, input);
    const int cap = 8192;
    std::string out(static_cast<size_t>(cap), '\0');
    const int n = needle_complete(
        query.c_str(),
        maxTokens > 8 ? maxTokens : 64,
        out.data(),
        cap);
    if (n < 0) {
        POCKET_NEEDLE_LOGE("needle_complete rc=%d", n);
        return env->NewStringUTF("");
    }
    if (n < cap) out.resize(static_cast<size_t>(n));
    else out.resize(static_cast<size_t>(cap));
    while (!out.empty() && out.back() == '\0') out.pop_back();
    return new_jstring(env, out);
}

extern "C" JNIEXPORT void JNICALL
Java_app_sepzok_runtime_llm_NeedleBackend_nativeReset(JNIEnv *, jobject) {
    needle_reset();
}

extern "C" JNIEXPORT void JNICALL
Java_app_sepzok_runtime_llm_NeedleBackend_nativeUnload(JNIEnv *, jobject) {
    needle_reset();
}
