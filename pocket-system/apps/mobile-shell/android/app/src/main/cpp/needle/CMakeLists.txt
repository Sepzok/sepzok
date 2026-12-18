cmake_minimum_required(VERSION 3.22.1)
project(sepzok_needle)

set(CMAKE_CXX_STANDARD 17)

if(NOT DEFINED NEEDLE_LIB_DIR OR NEEDLE_LIB_DIR STREQUAL "")
  set(NEEDLE_LIB_DIR "${CMAKE_CURRENT_LIST_DIR}/../../../../../../../vendor/needle-android")
endif()

set(NEEDLE_A "${NEEDLE_LIB_DIR}/libneedle.a")
if(NOT EXISTS "${NEEDLE_A}")
  message(FATAL_ERROR "libneedle.a missing at ${NEEDLE_A}")
endif()

add_library(sepzok_needle SHARED sepzok_needle_jni.cpp)
target_include_directories(sepzok_needle PRIVATE "${CMAKE_CURRENT_LIST_DIR}")
target_link_options(sepzok_needle PRIVATE "-Wl,-z,max-page-size=16384")
target_link_libraries(sepzok_needle
  "${NEEDLE_A}"
  android
  log
)
