#include <jni.h>
#include <android/log.h>
#include <algorithm>
#include <cstdint>
#include <exception>
#include <string>
#include <vector>
#include <atomic>
#include <mutex>

#include "llama.h"

#ifdef POCKET_LLM_HAS_MTMD
#include "mtmd.h"
#include "mtmd-helper.h"
#endif

namespace {

#define POCKET_LLM_LOGI(...) __android_log_print(ANDROID_LOG_INFO, "sepzok_llm", __VA_ARGS__)
#define POCKET_LLM_LOGE(...) __android_log_print(ANDROID_LOG_ERROR, "sepzok_llm", __VA_ARGS__)

std::mutex g_lock;
std::string g_load_logs;
std::string g_chat_error;
bool g_log_hooked = false;
const size_t kMaxLoadLogs = 1024;

void set_chat_error(const std::string & err) {
    g_chat_error = err;
    if (!err.empty()) {
        POCKET_LLM_LOGE("%s", err.c_str());
    }
}

void llama_log_cb(enum ggml_log_level level, const char * text, void * /*user*/) {
    if (!text || !text[0]) return;
    if (level < GGML_LOG_LEVEL_WARN) return;
    g_load_logs.append(text);
    if (g_load_logs.size() > kMaxLoadLogs) {
        g_load_logs.erase(0, g_load_logs.size() - kMaxLoadLogs);
    }
    if (level >= GGML_LOG_LEVEL_ERROR) {
        POCKET_LLM_LOGE("%s", text);
    }
}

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

void ensure_log_hooked() {
    if (g_log_hooked) return;
    llama_log_set(llama_log_cb, nullptr);
    g_log_hooked = true;
}
llama_model * g_model = nullptr;
llama_context * g_ctx = nullptr;
llama_sampler * g_smpl = nullptr;
#ifdef POCKET_LLM_HAS_MTMD
mtmd_context * g_mtmd = nullptr;
#endif
std::atomic<bool> g_cancel{false};
bool g_backend = false;

void unload_mtmd_locked() {
#ifdef POCKET_LLM_HAS_MTMD
    if (g_mtmd) {
        mtmd_free(g_mtmd);
        g_mtmd = nullptr;
    }
#endif
}

void unload_locked() {
    unload_mtmd_locked();
    if (g_smpl) {
        llama_sampler_free(g_smpl);
        g_smpl = nullptr;
    }
    if (g_ctx) {
        llama_free(g_ctx);
        g_ctx = nullptr;
    }
    if (g_model) {
        llama_model_free(g_model);
        g_model = nullptr;
    }
}

void emit_phase(JNIEnv * env, jobject thiz, const char * phase) {
    if (!env || !thiz || !phase || !phase[0]) return;
    jclass cls = env->GetObjectClass(thiz);
    if (!cls) return;
    jmethodID mid = env->GetMethodID(cls, "onNativePhase", "(Ljava/lang/String;)V");
    env->DeleteLocalRef(cls);
    if (!mid) {
        if (env->ExceptionCheck()) env->ExceptionClear();
        return;
    }
    jstring js = env->NewStringUTF(phase);
    if (!js) return;
    env->CallVoidMethod(thiz, mid, js);
    env->DeleteLocalRef(js);
    if (env->ExceptionCheck()) env->ExceptionClear();
}

std::string sample_locked(int max_tokens, JNIEnv * env, jobject thiz) {
    if (!g_ctx || !g_model || !g_smpl) return "";
    const llama_vocab * vocab = llama_model_get_vocab(g_model);
    std::string out;
    int n_out = 0;
    for (int i = 0; i < max_tokens; ++i) {
        if (g_cancel.load()) break;
        const llama_token id = llama_sampler_sample(g_smpl, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, id)) break;
        char buf[256];
        const int n = llama_token_to_piece(vocab, id, buf, (int32_t) sizeof(buf), 0, true);
        if (n > 0) out.append(buf, (size_t) n);
        n_out = i + 1;
        if (i == 0) emit_phase(env, thiz, "first_token");
        llama_batch next = llama_batch_get_one(const_cast<llama_token *>(&id), 1);
        if (llama_decode(g_ctx, next) != 0) break;
    }
    POCKET_LLM_LOGI("sampled tokens=%d chars=%zu", n_out, out.size());
    return out;
}

std::string generate_locked(const std::string & prompt, int max_tokens, JNIEnv * env, jobject thiz) {
    g_chat_error.clear();
    if (!g_ctx || !g_model || !g_smpl) {
        set_chat_error("not_loaded");
        return "";
    }
    g_cancel.store(false);
    const llama_vocab * vocab = llama_model_get_vocab(g_model);
    const int n_prompt_max = (int) prompt.size() + 8;
    std::vector<llama_token> tokens(n_prompt_max);
    const int n_tok = llama_tokenize(
        vocab,
        prompt.c_str(),
        (int32_t) prompt.size(),
        tokens.data(),
        (int32_t) tokens.size(),
        true,
        true);
    if (n_tok < 0) {
        set_chat_error("tokenize");
        return "";
    }
    tokens.resize(n_tok);
    const int n_ctx = (int) llama_n_ctx(g_ctx);
    int32_t n_batch = g_ctx ? (int32_t) llama_n_batch(g_ctx) : 512;
    if (n_batch <= 0) n_batch = 512;
    POCKET_LLM_LOGI(
        "prompt tokens=%d n_ctx=%d n_batch=%d max_out=%d",
        n_tok,
        n_ctx,
        (int) n_batch,
        max_tokens);
    if (n_ctx > 0 && n_tok + 8 >= n_ctx) {
        set_chat_error(
            "prompt_too_long tokens=" + std::to_string(n_tok) + " n_ctx=" + std::to_string(n_ctx));
        return "";
    }
    llama_memory_clear(llama_get_memory(g_ctx), true);
    for (int pos = 0; pos < n_tok; ) {
        if (g_cancel.load()) {
            set_chat_error("cancelled");
            return "";
        }
        const int n = std::min((int) n_batch, n_tok - pos);
        llama_batch batch = llama_batch_get_one(tokens.data() + pos, n);
        if (llama_decode(g_ctx, batch) != 0) {
            set_chat_error(
                "decode tokens=" + std::to_string(n_tok) +
                " pos=" + std::to_string(pos) +
                " n_batch=" + std::to_string((int) n_batch));
            return "";
        }
        pos += n;
    }
    const int remain = n_ctx > 0 ? n_ctx - n_tok - 8 : max_tokens;
    if (remain < 8) {
        set_chat_error(
            "prompt_too_long tokens=" + std::to_string(n_tok) + " n_ctx=" + std::to_string(n_ctx));
        return "";
    }
    emit_phase(env, thiz, "sample");
    return sample_locked(std::min(max_tokens, remain), env, thiz);
}

#ifdef POCKET_LLM_HAS_MTMD
std::string generate_vision_locked(
    const std::string & prompt,
    const std::vector<std::vector<unsigned char>> & images,
    int max_tokens,
    JNIEnv * env,
    jobject thiz) {
    if (!g_ctx || !g_model || !g_smpl || !g_mtmd) return "";
    g_cancel.store(false);
    emit_phase(env, thiz, "vision_bitmap");
    mtmd::bitmaps bitmaps;
    for (const auto & img : images) {
        if (g_cancel.load()) return "";
        mtmd_bitmap * bm = mtmd_helper_bitmap_init_from_buf(g_mtmd, img.data(), img.size());
        if (!bm) return "";
        bitmaps.entries.emplace_back(bm);
    }
    mtmd_input_text text{};
    text.text = prompt.c_str();
    text.add_special = true;
    text.parse_special = true;
    mtmd::input_chunks chunks(mtmd_input_chunks_init());
    auto cptr = bitmaps.c_ptr();
    emit_phase(env, thiz, "vision_tokenize");
    if (mtmd_tokenize(g_mtmd, chunks.ptr.get(), &text, cptr.data(), cptr.size()) != 0) {
        return "";
    }
    const int n_tok = (int) mtmd_helper_get_n_tokens(chunks.ptr.get());
    const int n_ctx = (int) llama_n_ctx(g_ctx);
    POCKET_LLM_LOGI("vision tokens=%d n_ctx=%d images=%zu", n_tok, n_ctx, images.size());
    if (n_ctx > 0 && n_tok + 8 >= n_ctx) {
        POCKET_LLM_LOGI("vision tokens exceed n_ctx");
        return "";
    }
    llama_memory_clear(llama_get_memory(g_ctx), true);
    llama_pos n_past = 0;
    int32_t n_batch = g_ctx ? (int32_t) llama_n_batch(g_ctx) : 512;
    if (n_batch <= 0) n_batch = 512;
    emit_phase(env, thiz, "vision_eval");
    if (mtmd_helper_eval_chunks(g_mtmd, g_ctx, chunks.ptr.get(), 0, 0, n_batch, true, &n_past) != 0) {
        return "";
    }
    emit_phase(env, thiz, "vision_sample");
    return sample_locked(max_tokens, env, thiz);
}
#endif

bool load_mtmd_locked(const char * mmproj, int n_threads, int n_ctx) {
#ifdef POCKET_LLM_HAS_MTMD
    if (!mmproj || !mmproj[0] || !g_model) return true;
    mtmd_context_params mparams = mtmd_context_params_default();
    mparams.use_gpu = false;
    mparams.print_timings = false;
    mparams.n_threads = n_threads > 0 ? n_threads : 2;
    mparams.warmup = false;
    // BF16 mmproj CLIP is the vision bottleneck; keep tiles small (64 @ 512 ctx).
    mparams.image_max_tokens = n_ctx > 0 ? std::min(64, std::max(32, n_ctx / 8)) : 64;
    g_mtmd = mtmd_init_from_file(mmproj, g_model, mparams);
    return g_mtmd != nullptr;
#else
    (void) mmproj;
    (void) n_threads;
    (void) n_ctx;
    return mmproj == nullptr || mmproj[0] == '\0';
#endif
}

} // namespace

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeLoad(
    JNIEnv * env,
    jobject /* thiz */,
    jstring path,
    jstring mmproj,
    jint n_ctx,
    jint n_threads) {
    const char * cpath = env->GetStringUTFChars(path, nullptr);
    const char * cmmproj = mmproj ? env->GetStringUTFChars(mmproj, nullptr) : nullptr;
    std::lock_guard<std::mutex> lock(g_lock);
    ensure_log_hooked();
    g_load_logs.clear();
    const uint32_t n_batch_cap = 512;
    try {
        if (!g_backend) {
            llama_backend_init();
            g_backend = true;
        }
        unload_locked();
        llama_model_params mparams = llama_model_default_params();
        mparams.use_mmap = true;
        mparams.use_mlock = false;
        g_model = llama_model_load_from_file(cpath, mparams);
        env->ReleaseStringUTFChars(path, cpath);
        cpath = nullptr;
        if (!g_model) {
            if (cmmproj) env->ReleaseStringUTFChars(mmproj, cmmproj);
            return env->NewStringUTF("model_file");
        }
        llama_context_params cparams = llama_context_default_params();
        cparams.n_ctx = n_ctx > 0 ? n_ctx : 512;
        cparams.n_batch = std::min<uint32_t>(cparams.n_ctx, n_batch_cap);
        cparams.n_ubatch = std::min<uint32_t>(cparams.n_batch, n_batch_cap);
        cparams.n_threads = n_threads > 0 ? n_threads : 2;
        cparams.n_threads_batch = cparams.n_threads;
        g_ctx = llama_init_from_model(g_model, cparams);
        if (!g_ctx) {
            unload_locked();
            if (cmmproj) env->ReleaseStringUTFChars(mmproj, cmmproj);
            return env->NewStringUTF("context");
        }
        auto sparams = llama_sampler_chain_default_params();
        g_smpl = llama_sampler_chain_init(sparams);
        llama_sampler_chain_add(g_smpl, llama_sampler_init_temp(0.7f));
        llama_sampler_chain_add(g_smpl, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));
        if (cmmproj && cmmproj[0] && !load_mtmd_locked(cmmproj, n_threads, n_ctx)) {
            unload_locked();
            env->ReleaseStringUTFChars(mmproj, cmmproj);
            return env->NewStringUTF("mmproj");
        }
        if (cmmproj) env->ReleaseStringUTFChars(mmproj, cmmproj);
        return env->NewStringUTF("");
    } catch (const std::exception & e) {
        unload_locked();
        g_load_logs.append(e.what());
        if (cpath) env->ReleaseStringUTFChars(path, cpath);
        if (cmmproj) env->ReleaseStringUTFChars(mmproj, cmmproj);
        return env->NewStringUTF("exception");
    } catch (...) {
        unload_locked();
        if (cpath) env->ReleaseStringUTFChars(path, cpath);
        if (cmmproj) env->ReleaseStringUTFChars(mmproj, cmmproj);
        return env->NewStringUTF("exception");
    }
}

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeLastLoadError(JNIEnv * env, jobject) {
    std::lock_guard<std::mutex> lock(g_lock);
    return new_jstring(env, g_load_logs);
}

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeLastChatError(JNIEnv * env, jobject) {
    std::lock_guard<std::mutex> lock(g_lock);
    return new_jstring(env, g_chat_error);
}

extern "C" JNIEXPORT void JNICALL
Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeUnload(JNIEnv *, jobject) {
    std::lock_guard<std::mutex> lock(g_lock);
    unload_locked();
}

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeChat(
    JNIEnv * env,
    jobject thiz,
    jstring prompt,
    jint max_tokens) {
    const char * cprompt = env->GetStringUTFChars(prompt, nullptr);
    std::string in(cprompt ? cprompt : "");
    env->ReleaseStringUTFChars(prompt, cprompt);
    std::string out;
    try {
        std::lock_guard<std::mutex> lock(g_lock);
        out = generate_locked(in, max_tokens > 0 ? max_tokens : 64, env, thiz);
    } catch (const std::exception & e) {
        std::lock_guard<std::mutex> lock(g_lock);
        set_chat_error(std::string("exception ") + e.what());
        return env->NewStringUTF("");
    } catch (...) {
        std::lock_guard<std::mutex> lock(g_lock);
        set_chat_error("exception");
        return env->NewStringUTF("");
    }
    return new_jstring(env, out);
}

extern "C" JNIEXPORT jstring JNICALL
Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeChatVision(
    JNIEnv * env,
    jobject thiz,
    jstring prompt,
    jobjectArray images,
    jint max_tokens) {
    const char * cprompt = env->GetStringUTFChars(prompt, nullptr);
    std::string in(cprompt ? cprompt : "");
    env->ReleaseStringUTFChars(prompt, cprompt);
#ifdef POCKET_LLM_HAS_MTMD
    std::vector<std::vector<unsigned char>> bufs;
    if (images) {
        const jsize n = env->GetArrayLength(images);
        bufs.reserve((size_t) n);
        for (jsize i = 0; i < n; ++i) {
            auto bytes = reinterpret_cast<jbyteArray>(env->GetObjectArrayElement(images, i));
            if (!bytes) continue;
            const jsize len = env->GetArrayLength(bytes);
            std::vector<unsigned char> one((size_t) len);
            env->GetByteArrayRegion(bytes, 0, len, reinterpret_cast<jbyte *>(one.data()));
            env->DeleteLocalRef(bytes);
            if (!one.empty()) bufs.push_back(std::move(one));
        }
    }
    std::string out;
    try {
        std::lock_guard<std::mutex> lock(g_lock);
        if (bufs.empty() || !g_mtmd) {
            out = generate_locked(in, max_tokens > 0 ? max_tokens : 64, env, thiz);
        } else {
            out = generate_vision_locked(in, bufs, max_tokens > 0 ? max_tokens : 64, env, thiz);
        }
    } catch (const std::exception & e) {
        std::lock_guard<std::mutex> lock(g_lock);
        set_chat_error(std::string("exception ") + e.what());
        return env->NewStringUTF("");
    } catch (...) {
        std::lock_guard<std::mutex> lock(g_lock);
        set_chat_error("exception");
        return env->NewStringUTF("");
    }
    return new_jstring(env, out);
#else
    (void) images;
    std::string out;
    try {
        std::lock_guard<std::mutex> lock(g_lock);
        out = generate_locked(in, max_tokens > 0 ? max_tokens : 64, env, thiz);
    } catch (const std::exception & e) {
        std::lock_guard<std::mutex> lock(g_lock);
        set_chat_error(std::string("exception ") + e.what());
        return env->NewStringUTF("");
    } catch (...) {
        std::lock_guard<std::mutex> lock(g_lock);
        set_chat_error("exception");
        return env->NewStringUTF("");
    }
    return new_jstring(env, out);
#endif
}

extern "C" JNIEXPORT jboolean JNICALL
Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeHasVision(JNIEnv *, jobject) {
#ifdef POCKET_LLM_HAS_MTMD
    std::lock_guard<std::mutex> lock(g_lock);
    return g_mtmd ? JNI_TRUE : JNI_FALSE;
#else
    return JNI_FALSE;
#endif
}

extern "C" JNIEXPORT void JNICALL
Java_app_sepzok_runtime_llm_LlamaCppBackend_nativeCancel(JNIEnv *, jobject) {
    g_cancel.store(true);
}
