package app.sepzok.plugin

/** Generated from each plugin absent.json. Do not edit. */
object AbsentCatalog {
    const val JSON = """
{
  "alert-fullscreen": {
    "default": {
      "ok": false,
      "status": 400,
      "body": {
        "error": "未知全屏提醒方法：{{method}}"
      }
    },
    "methods": {
      "requestPermission": {
        "@action": "requestAlertPermissions",
        "ok": true,
        "status": 200,
        "body": {
          "pending": true
        }
      },
      "available": {
        "ok": true,
        "status": 200,
        "body": {
          "present": false,
          "scheduleNative": false,
          "canScheduleExact": false,
          "notificationsEnabled": {
            "@host": "notificationsEnabled"
          },
          "canUseFullScreenIntent": false,
          "backgroundReliable": false,
          "needsSettings": []
        }
      },
      "schedule": {
        "ok": false,
        "status": 403,
        "body": {
          "error": "当前安装包不能全屏提醒"
        }
      },
      "cancel": {
        "ok": true,
        "status": 200,
        "body": {
          "cancelled": false
        }
      },
      "cancelAll": {
        "@require": "appId",
        "@missing": {
          "ok": false,
          "status": 400,
          "body": {
            "error": "缺少 appId"
          }
        },
        "ok": true,
        "status": 200,
        "body": {
          "count": 0
        }
      },
      "clearStore": {
        "ok": true,
        "status": 200,
        "body": {
          "count": 0
        }
      },
      "list": {
        "ok": true,
        "status": 200,
        "body": {
          "alerts": []
        }
      }
    }
  },
  "composition-input": {
    "default": {
      "ok": false,
      "status": 403,
      "body": {
        "error": "当前安装包没有输入法"
      }
    },
    "methods": {
      "status": {
        "ok": true,
        "status": 200,
        "body": {
          "available": false,
          "enabled": false,
          "current": false,
          "engineInstalled": false,
          "asrPackId": "",
          "asrReady": false,
          "micGranted": false,
          "presenceLevel": 50,
          "title": "",
          "holdLabel": "",
          "readyHint": "",
          "claimedAppId": "",
          "currentKeyboardAppId": "",
          "keyboardApps": [],
          "hasKeyboard": false,
          "inputViewActive": false,
          "secret": false,
          "inputType": 0,
          "keyboardHeightPx": 280,
          "secretPad": true,
          "keySound": true,
          "keyHaptics": true,
          "surface": "none"
        }
      }
    }
  },
  "step-counter": {
    "default": {
      "ok": false,
      "status": 400,
      "body": {
        "error": "未知运动方法：{{method}}"
      }
    },
    "methods": {
      "available": {
        "ok": true,
        "status": 200,
        "body": {
          "steps": false,
          "source": null
        }
      },
      "getSteps": {
        "ok": true,
        "status": 200,
        "body": {
          "ok": false,
          "reason": "unsupported"
        }
      }
    }
  },
  "pack-apk": {
    "default": {
      "ok": false,
      "error": "当前安装包不能打成安装包"
    },
    "methods": {
      "available": {
        "ok": true,
        "hasTemplate": false
      }
    }
  },
  "asset-library": {
    "default": {
      "ok": false,
      "status": 501,
      "body": {
        "error": "当前安装包没有立体游戏素材下载。",
        "code": "shipping_cap"
      }
    },
    "methods": {
      "available": {
        "ok": true,
        "status": 200,
        "body": {
          "available": false,
          "installed": false,
          "downloading": false
        }
      },
      "cancel": {
        "ok": true,
        "status": 200,
        "body": {
          "canceled": false
        }
      },
      "remove": {
        "@action": "deleteRelative",
        "@path": "asset-kits",
        "ok": true,
        "status": 200,
        "body": {
          "removed": true
        }
      }
    }
  },
  "ondevice-engine-laya": {
    "routes": [
      {
        "prefix": "",
        "bridge": "decision"
      }
    ]
  },
  "ondevice-engine-sherpa": {
    "default": {
      "ok": false,
      "status": 501,
      "body": {
        "error": "当前安装包没有语音引擎",
        "code": "engine_not_installed"
      }
    }
  },
  "ondevice-engine-llamacpp": {
    "default": {
      "ok": false,
      "status": 501,
      "body": {
        "error": "当前安装包没有对话引擎",
        "code": "engine_not_installed"
      }
    }
  },
  "ondevice-engine-sdcpp": {
    "default": {
      "ok": false,
      "status": 501,
      "body": {
        "error": "当前安装包没有出图引擎",
        "code": "engine_not_installed"
      }
    }
  },
  "create-video": {
    "default": {
      "ok": false,
      "status": 501,
      "body": {
        "error": "当前安装包不能剪辑视频",
        "code": "unsupported"
      }
    },
    "methods": {
      "available": {
        "ok": true,
        "status": 200,
        "body": {
          "available": false,
          "reason": "unsupported"
        }
      }
    }
  },
  "ondevice-base": {
    "default": {
      "ok": false,
      "status": 501,
      "body": {
        "error": "当前安装包没有本机模型管理",
        "code": "ondevice_base_missing"
      }
    }
  },
  "ondevice-engine-ort": {
    "routes": [
      {
        "prefix": "ocr/",
        "bridge": "ocr"
      },
      {
        "prefix": "detect/",
        "bridge": "detect"
      }
    ],
    "default": {
      "ok": false,
      "status": 400,
      "body": {
        "error": "未知方法：{{method}}"
      }
    }
  },
  "host-permissions": {
    "default": {
      "ok": false,
      "status": 404,
      "body": {
        "error": "当前安装包没有系统权限桥"
      }
    }
  },
  "device-bridge": {
    "default": {
      "ok": false,
      "status": 404,
      "body": {
        "error": "当前安装包没有设备能力"
      }
    },
    "methods": {
      "available": {
        "ok": true,
        "status": 200,
        "body": {
          "vibrate": false,
          "wakeLock": false
        }
      }
    }
  },
  "motion-bridge": {
    "default": {
      "ok": false,
      "status": 404,
      "body": {
        "error": "当前安装包没有体感"
      }
    },
    "methods": {
      "available": {
        "ok": true,
        "status": 200,
        "body": {
          "accelerometer": false,
          "gyroscope": false,
          "rotation": false,
          "permission": "unsupported"
        }
      }
    }
  },
  "speech-capture": {
    "default": {
      "ok": false,
      "status": 404,
      "body": {
        "error": "当前安装包没有麦克风采集"
      }
    },
    "methods": {
      "available": {
        "ok": true,
        "status": 200,
        "body": {
          "available": false
        }
      }
    }
  },
  "orientation-bridge": {
    "default": {
      "ok": false,
      "status": 404,
      "body": {
        "error": "当前安装包不能锁定屏幕方向"
      }
    }
  },
  "capture-consent": {
    "default": {
      "ok": false,
      "status": 404,
      "body": {
        "error": "当前安装包没有传感器采集确认"
      }
    },
    "methods": {
      "complete": {
        "ok": true,
        "status": 200,
        "body": {
          "allowed": false
        }
      }
    }
  },
  "shell-version": {
    "methods": {
      "getLocalVersion": {
        "ok": true,
        "status": 200,
        "body": {
          "@host": "shellVersion"
        }
      }
    },
    "default": {
      "ok": false,
      "status": 404,
      "body": {
        "error": "当前安装包没有版本桥"
      }
    }
  }
}
"""
}
