cmake_minimum_required(VERSION 3.22.1)
project(sepzok_llm)

set(CMAKE_CXX_STANDARD 17)

set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_COMMON OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_CPU_KLEIDIAI OFF CACHE BOOL "" FORCE)
# Cross-compile: NATIVE=OFF drops DOTPROD. armv8.2+dotprod+fp16 covers phones
# that can run the 0.8B VL pack; i8mm stays off (needs armv8.6).
set(GGML_CPU_ARM_ARCH "armv8.2-a+dotprod+fp16" CACHE STRING "" FORCE)
# One SHARED sepzok_llm.so; llama/ggml/mtmd stay static so APK/jniLibs is a single file.
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)

if(NOT DEFINED POCKET_LLAMA_DIR OR POCKET_LLAMA_DIR STREQUAL "")
  set(POCKET_LLAMA_DIR "${CMAKE_CURRENT_LIST_DIR}/../../../../../../../vendor/llama.cpp")
endif()

if(NOT EXISTS "${POCKET_LLAMA_DIR}/CMakeLists.txt")
  message(FATAL_ERROR "vendor/llama.cpp is missing. Run scripts/vendor-llamacpp.sh")
endif()

add_subdirectory("${POCKET_LLAMA_DIR}" llama_build)

add_library(sepzok_llm SHARED sepzok_llm_jni.cpp)
target_link_options(sepzok_llm PRIVATE "-Wl,-z,max-page-size=16384")
target_link_libraries(sepzok_llm llama android log)

set(MTMD_DIR "${POCKET_LLAMA_DIR}/tools/mtmd")
if(EXISTS "${MTMD_DIR}/mtmd.cpp")
  file(GLOB MTMD_MODEL_SRCS "${MTMD_DIR}/models/*.cpp")
  add_library(mtmd STATIC
    "${MTMD_DIR}/mtmd.cpp"
    "${MTMD_DIR}/mtmd-audio.cpp"
    "${MTMD_DIR}/mtmd-image.cpp"
    "${MTMD_DIR}/mtmd-helper.cpp"
    "${MTMD_DIR}/clip.cpp"
    ${MTMD_MODEL_SRCS}
  )
  set_target_properties(mtmd PROPERTIES POSITION_INDEPENDENT_CODE ON)
  target_link_libraries(mtmd PUBLIC ggml llama)
  target_include_directories(mtmd PUBLIC "${MTMD_DIR}")
  target_include_directories(mtmd PRIVATE "${POCKET_LLAMA_DIR}" "${POCKET_LLAMA_DIR}/vendor")
  target_compile_features(mtmd PRIVATE cxx_std_17)
  if(ANDROID)
    target_compile_options(mtmd PRIVATE -Wno-cast-qual -Wno-missing-prototypes)
  endif()
  target_link_libraries(sepzok_llm mtmd)
  target_compile_definitions(sepzok_llm PRIVATE POCKET_LLM_HAS_MTMD=1)
endif()
