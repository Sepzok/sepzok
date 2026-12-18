cmake_minimum_required(VERSION 3.22.1)
project(sepzok_image)

set(CMAKE_CXX_STANDARD 17)

set(SD_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(SD_BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(SD_WEBP OFF CACHE BOOL "" FORCE)
set(SD_WEBM OFF CACHE BOOL "" FORCE)
set(SD_CUDA OFF CACHE BOOL "" FORCE)
set(SD_METAL OFF CACHE BOOL "" FORCE)
set(SD_VULKAN OFF CACHE BOOL "" FORCE)
set(SD_OPENCL OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_CPU_KLEIDIAI OFF CACHE BOOL "" FORCE)
set(GGML_CPU_ARM_ARCH "armv8.2-a+dotprod+fp16" CACHE STRING "" FORCE)
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)

if(NOT DEFINED POCKET_SDCPP_DIR OR POCKET_SDCPP_DIR STREQUAL "")
  set(POCKET_SDCPP_DIR "${CMAKE_CURRENT_LIST_DIR}/../../../../../../../../vendor/stable-diffusion.cpp")
endif()

if(NOT EXISTS "${POCKET_SDCPP_DIR}/CMakeLists.txt")
  message(FATAL_ERROR "vendor/stable-diffusion.cpp is missing. Run scripts/vendor-stable-diffusion-cpp.sh")
endif()

add_subdirectory("${POCKET_SDCPP_DIR}" sdcpp_build)

add_library(sepzok_image SHARED sepzok_image_jni.cpp)
target_link_options(sepzok_image PRIVATE "-Wl,-z,max-page-size=16384")
target_include_directories(sepzok_image PRIVATE "${POCKET_SDCPP_DIR}/include")
target_link_libraries(sepzok_image stable-diffusion android log)
