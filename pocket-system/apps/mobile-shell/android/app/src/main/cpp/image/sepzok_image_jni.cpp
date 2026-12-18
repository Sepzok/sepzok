#include <jni.h>
#include <android/log.h>
#include <cstdint>
#include <mutex>
#include <random>
#include <string>
#include <vector>

#include "stable-diffusion.h"

namespace {

#define POCKET_IMAGE_LOGI(...) __android_log_print(ANDROID_LOG_INFO, "sepzok_image", __VA_ARGS__)
#define POCKET_IMAGE_LOGE(...) __android_log_print(ANDROID_LOG_ERROR, "sepzok_image", __VA_ARGS__)

std::mutex g_lock;
std::string g_load_logs;
const size_t kMaxLoadLogs = 1024;
sd_ctx_t* g_ctx = nullptr;
std::string g_model_path;
JavaVM* g_vm = nullptr;
jobject g_backend = nullptr;
jmethodID g_progress_mid = nullptr;
jmethodID g_preview_mid = nullptr;

struct GenCb {
    int steps;
};

/** JNI NewStringUTF aborts on invalid modified-UTF-8. Load logs often are. */
std::u16string utf8_to_utf16_lossy(const std::string& in) {
    std::u16string out;
    out.reserve(in.size());
    const unsigned char* p = reinterpret_cast<const unsigned char*>(in.data());
    const unsigned char* end = p + in.size();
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

jstring new_jstring(JNIEnv* env, const std::string& s) {
    if (!env) return nullptr;
    if (s.empty()) return env->NewStringUTF("");
    const std::u16string u16 = utf8_to_utf16_lossy(s);
    return env->NewString(reinterpret_cast<const jchar*>(u16.data()), (jsize)u16.size());
}

void log_cb(enum sd_log_level_t level, const char* text, void* /*data*/) {
    if (!text) return;
    if (level == SD_LOG_ERROR || level == SD_LOG_WARN) {
        g_load_logs.append(text);
        if (g_load_logs.size() > kMaxLoadLogs) {
            g_load_logs.erase(0, g_load_logs.size() - kMaxLoadLogs);
        }
    }
    switch (level) {
        case SD_LOG_ERROR:
            POCKET_IMAGE_LOGE("%s", text);
            break;
        case SD_LOG_WARN:
            __android_log_print(ANDROID_LOG_WARN, "sepzok_image", "%s", text);
            break;
        default:
            POCKET_IMAGE_LOGI("%s", text);
            break;
    }
}

void unload_locked() {
    if (g_ctx) {
        free_sd_ctx(g_ctx);
        g_ctx = nullptr;
    }
    g_model_path.clear();
}

JNIEnv* env_for_callback(bool* attached) {
    *attached = false;
    if (!g_vm) return nullptr;
    JNIEnv* env = nullptr;
    if (g_vm->GetEnv(reinterpret_cast<void**>(&env), JNI_VERSION_1_6) == JNI_OK) {
        return env;
    }
    if (g_vm->AttachCurrentThread(&env, nullptr) != JNI_OK) return nullptr;
    *attached = true;
    return env;
}

void progress_cb(int step, int steps, float /*time*/, void* /*data*/) {
    if (!g_backend || !g_progress_mid) return;
    bool attached = false;
    JNIEnv* env = env_for_callback(&attached);
    if (!env) return;
    env->CallVoidMethod(g_backend, g_progress_mid, step, steps);
    if (env->ExceptionCheck()) env->ExceptionClear();
    if (attached) g_vm->DetachCurrentThread();
}

void preview_cb(int step, int frame_count, sd_image_t* frames, bool /*is_noisy*/, void* data) {
    if (!frames || frame_count <= 0 || !frames[0].data) return;
    if (!g_backend || !g_preview_mid) return;
    bool attached = false;
    JNIEnv* env = env_for_callback(&attached);
    if (!env) return;
    const sd_image_t& img = frames[0];
    const int w = static_cast<int>(img.width);
    const int h = static_cast<int>(img.height);
    const int ch = static_cast<int>(img.channel);
    if (w <= 0 || h <= 0 || ch < 3) {
        if (attached) g_vm->DetachCurrentThread();
        return;
    }
    const jsize nbytes = static_cast<jsize>(w) * h * ch;
    jbyteArray arr = env->NewByteArray(nbytes);
    if (!arr) {
        if (attached) g_vm->DetachCurrentThread();
        return;
    }
    env->SetByteArrayRegion(arr, 0, nbytes, reinterpret_cast<const jbyte*>(img.data));
    const int total = data ? static_cast<GenCb*>(data)->steps : 0;
    env->CallVoidMethod(g_backend, g_preview_mid, step, total, arr, w, h);
    if (env->ExceptionCheck()) env->ExceptionClear();
    env->DeleteLocalRef(arr);
    if (attached) g_vm->DetachCurrentThread();
}

void bind_backend(JNIEnv* env, jobject thiz) {
    if (!env || !thiz) return;
    jclass cls = env->GetObjectClass(thiz);
    if (!cls) return;
    g_progress_mid = env->GetMethodID(cls, "onNativeProgress", "(II)V");
    g_preview_mid = env->GetMethodID(cls, "onNativePreview", "(II[BII)V");
    env->DeleteLocalRef(cls);
    if (g_backend) {
        env->DeleteGlobalRef(g_backend);
        g_backend = nullptr;
    }
    g_backend = env->NewGlobalRef(thiz);
}

void clear_gen_callbacks() {
    sd_set_progress_callback(nullptr, nullptr);
    sd_set_preview_callback(nullptr, PREVIEW_NONE, 0, false, false, nullptr);
}

}  // namespace

extern "C" JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void* /*reserved*/) {
    g_vm = vm;
    return JNI_VERSION_1_6;
}

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_image_SdCppBackend_nativeLoad(JNIEnv* env, jobject /*thiz*/, jstring path, jint n_threads) {
    if (!env || !path) return env ? env->NewStringUTF("empty_path") : nullptr;
    const char* cpath = env->GetStringUTFChars(path, nullptr);
    if (!cpath || !cpath[0]) {
        if (cpath) env->ReleaseStringUTFChars(path, cpath);
        return env->NewStringUTF("empty_path");
    }
    std::string model(cpath);
    env->ReleaseStringUTFChars(path, cpath);

    sd_set_log_callback(log_cb, nullptr);
    std::lock_guard<std::mutex> guard(g_lock);
    g_load_logs.clear();
    if (g_ctx && g_model_path == model) return env->NewStringUTF("");
    unload_locked();

    sd_ctx_params_t params;
    sd_ctx_params_init(&params);
    params.model_path = model.c_str();
    params.n_threads = n_threads > 0 ? n_threads : sd_get_num_physical_cores();
    params.enable_mmap = true;
    params.wtype = SD_TYPE_F16;

    g_model_path = model;
    params.model_path = g_model_path.c_str();
    POCKET_IMAGE_LOGI("new_sd_ctx path=%s threads=%d", g_model_path.c_str(), params.n_threads);
    g_ctx = new_sd_ctx(&params);
    if (!g_ctx) {
        POCKET_IMAGE_LOGE("new_sd_ctx failed");
        g_model_path.clear();
        return env->NewStringUTF("new_sd_ctx");
    }
    if (!sd_ctx_supports_image_generation(g_ctx)) {
        POCKET_IMAGE_LOGE("ctx does not support image generation");
        unload_locked();
        return env->NewStringUTF("no_image_gen");
    }
    return env->NewStringUTF("");
}

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_image_SdCppBackend_nativeLastLoadError(JNIEnv* env, jobject) {
    std::lock_guard<std::mutex> guard(g_lock);
    return new_jstring(env, g_load_logs);
}

extern "C" JNIEXPORT void JNICALL
Java_app_sepzok_runtime_image_SdCppBackend_nativeUnload(JNIEnv* /*env*/, jobject /*thiz*/) {
    std::lock_guard<std::mutex> guard(g_lock);
    unload_locked();
}

extern "C" JNIEXPORT jbyteArray JNICALL
Java_app_sepzok_runtime_image_SdCppBackend_nativeGenerate(
    JNIEnv* env,
    jobject thiz,
    jstring prompt,
    jstring negative_prompt,
    jint width,
    jint height,
    jint steps,
    jfloat cfg,
    jlong seed,
    jintArray out_wh,
    jlongArray out_seed) {
    if (!env || !prompt || !out_wh || !out_seed) return nullptr;
    if ((width != 512 && width != 768) || (height != 512 && height != 768)) {
        return nullptr;
    }
    if (steps < 1) steps = 1;
    if (steps > 20) steps = 20;
    if (cfg < 0.f) cfg = 0.f;
    if (cfg > 8.f) cfg = 8.f;

    const char* cprompt = env->GetStringUTFChars(prompt, nullptr);
    if (!cprompt || !cprompt[0]) {
        if (cprompt) env->ReleaseStringUTFChars(prompt, cprompt);
        return nullptr;
    }
    std::string prompt_str(cprompt);
    env->ReleaseStringUTFChars(prompt, cprompt);

    std::string negative_str;
    if (negative_prompt) {
        const char* cneg = env->GetStringUTFChars(negative_prompt, nullptr);
        if (cneg) {
            negative_str.assign(cneg);
            env->ReleaseStringUTFChars(negative_prompt, cneg);
        }
    }

    int64_t used_seed = seed;
    if (used_seed < 0) {
        std::random_device rd;
        used_seed = static_cast<int64_t>(static_cast<uint32_t>(rd()));
    }

    bind_backend(env, thiz);
    GenCb cb{steps};
    sd_set_progress_callback(progress_cb, &cb);
    sd_set_preview_callback(preview_cb, PREVIEW_PROJ, 1, true, false, &cb);

    sd_image_t* images = nullptr;
    int n_images = 0;
    {
        std::lock_guard<std::mutex> guard(g_lock);
        if (!g_ctx) {
            clear_gen_callbacks();
            return nullptr;
        }

        sd_img_gen_params_t gen;
        sd_img_gen_params_init(&gen);
        gen.prompt = prompt_str.c_str();
        gen.negative_prompt = negative_str.c_str();
        gen.width = width;
        gen.height = height;
        gen.sample_params.sample_steps = steps;
        gen.sample_params.sample_method = EULER_A_SAMPLE_METHOD;
        gen.sample_params.scheduler = DISCRETE_SCHEDULER;
        gen.sample_params.guidance.txt_cfg = cfg;
        gen.seed = used_seed;
        gen.batch_count = 1;

        POCKET_IMAGE_LOGI(
            "generate_image %dx%d steps=%d cfg=%.2f seed=%lld",
            width,
            height,
            steps,
            static_cast<double>(cfg),
            static_cast<long long>(used_seed));
        if (!generate_image(g_ctx, &gen, &images, &n_images) || !images || n_images <= 0) {
            POCKET_IMAGE_LOGE("generate_image failed");
            if (images) free_sd_images(images, n_images);
            clear_gen_callbacks();
            return nullptr;
        }
    }
    clear_gen_callbacks();

    const sd_image_t& img = images[0];
    if (!img.data || img.width == 0 || img.height == 0 || img.channel < 3) {
        free_sd_images(images, n_images);
        return nullptr;
    }
    const int w = static_cast<int>(img.width);
    const int h = static_cast<int>(img.height);
    const int ch = static_cast<int>(img.channel);
    const jsize nbytes = static_cast<jsize>(w) * h * ch;
    jbyteArray out = env->NewByteArray(nbytes);
    if (!out) {
        free_sd_images(images, n_images);
        return nullptr;
    }
    env->SetByteArrayRegion(out, 0, nbytes, reinterpret_cast<const jbyte*>(img.data));
    jint wh[2] = {w, h};
    env->SetIntArrayRegion(out_wh, 0, 2, wh);
    jlong seed_out[1] = {static_cast<jlong>(used_seed)};
    env->SetLongArrayRegion(out_seed, 0, 1, seed_out);
    free_sd_images(images, n_images);
    return out;
}
