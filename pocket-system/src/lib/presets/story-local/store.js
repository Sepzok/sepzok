/**
 * story-local persistence via localStorage (host-backed in Sepzok sandbox).
 * Prefix: story-local:
 */
;(function (global) {
  var PREFIX = 'story-local:'
  var KEY_PROJECTS = PREFIX + 'projects'
  var KEY_QUEUE = PREFIX + 'queue'
  var KEY_META = PREFIX + 'meta'

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key)
      if (!raw) return fallback
      return JSON.parse(raw)
    } catch (e) {
      console.warn('[story-local] read failed', key, e)
      return fallback
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
      return true
    } catch (e) {
      console.error('[story-local] write failed', key, e)
      return false
    }
  }

  function uid(prefix) {
    return (
      (prefix || 'id') +
      '_' +
      Date.now().toString(36) +
      '_' +
      Math.random().toString(36).slice(2, 8)
    )
  }

  function listProjects() {
    var list = readJson(KEY_PROJECTS, [])
    return Array.isArray(list) ? list : []
  }

  function saveProjects(list) {
    return writeJson(KEY_PROJECTS, list)
  }

  function getProject(id) {
    return (
      listProjects().find(function (p) {
        return p && p.id === id
      }) || null
    )
  }

  function upsertProject(project) {
    var list = listProjects()
    var i = list.findIndex(function (p) {
      return p.id === project.id
    })
    project.updatedAt = Date.now()
    if (i >= 0) list[i] = project
    else list.unshift(project)
    saveProjects(list)
    return project
  }

  function deleteProject(id) {
    var list = listProjects().filter(function (p) {
      return p.id !== id
    })
    saveProjects(list)
    var q = getQueue().filter(function (j) {
      return j.projectId !== id
    })
    saveQueue(q)
  }

  function createProject(title) {
    var now = Date.now()
    return upsertProject({
      id: uid('proj'),
      title: title || '未命名故事',
      hook: '',
      characters: '',
      outline: '',
      chapters: [],
      createdAt: now,
      updatedAt: now,
      isSeed: false,
    })
  }

  function getQueue() {
    var list = readJson(KEY_QUEUE, [])
    return Array.isArray(list) ? list : []
  }

  function saveQueue(list) {
    return writeJson(KEY_QUEUE, list)
  }

  function getMeta() {
    return readJson(KEY_META, { paused: false, seeded: false })
  }

  function setMeta(patch) {
    var m = Object.assign({}, getMeta(), patch || {})
    writeJson(KEY_META, m)
    return m
  }

  function seedSampleProject() {
    var now = Date.now()
    var project = {
      id: uid('proj'),
      title: '雨巷书铺',
      hook: '一场连绵秋雨里，旧书铺的门铃忽然响了——门外站着一个只记得书名、不记得自己名字的客人。',
      characters:
        '林晚：书铺第三代掌柜，记性极好，却不爱出门。\n阿青：失忆的客人，只记得一本绝版诗集的封面。\n顾叔：隔壁茶馆老板，爱打听，也爱护短。',
      outline:
        '1. 雨夜门铃：阿青进店，只说得出书名。\n2. 旧账本：林晚在账页夹缝发现同名借阅记录。\n3. 茶馆线索：顾叔提起多年前失踪的邮差。\n4. 阁楼钥匙：诗集背面藏着一枚生锈钥匙。\n5. 雨停之前：两人决定在天晴前找到记忆的落点。',
      chapters: [
        {
          id: uid('ch'),
          title: '门铃与雨声',
          body:
            '雨把整条巷子洗成同一片灰。林晚正把新到的线装书码上木架，门铃忽然一颤。\n\n门外站着个年轻人，衣袖湿透，手里却空空的。他开口第一句不是问路，而是报出一个书名——《巷口的灯》。\n\n「我只记得这个。」他说，「其它的，像被雨冲走了。」\n\n林晚没有立刻答。她听得出来：这不是玩笑，也不是试探。这是一个人把最后一点确定，小心翼翼地递过来。',
          createdAt: now - 86400000,
        },
        {
          id: uid('ch'),
          title: '账本夹缝',
          body:
            '灯芯跳了一下。林晚从柜台下抽出那本发黄的借阅账。纸页边缘卷起，墨迹却还清楚。\n\n她在第三十七页停住：同一书名，同一笔迹的批注——「勿外借。待本人取回。」日期是十二年前的秋天。\n\n阿青盯着那一行字，指节慢慢收紧。「那是我写的吗？」\n\n「我不知道。」林晚合上账本，「但书铺记得每一个来过的人。也许，它也记得你。」',
          createdAt: now - 43200000,
        },
      ],
      createdAt: now - 90000000,
      updatedAt: now - 3600000,
      isSeed: true,
    }
    upsertProject(project)
    return project
  }

  /** Seed a sample novel on first open when library is empty. */
  function ensureSeed() {
    var meta = getMeta()
    if (meta.seeded) return false
    if (listProjects().length > 0) {
      setMeta({ seeded: true })
      return false
    }
    seedSampleProject()
    setMeta({ seeded: true })
    return true
  }

  function clearSeedProjects() {
    var list = listProjects().filter(function (p) {
      return !p.isSeed
    })
    saveProjects(list)
    setMeta({ seeded: true })
  }

  function hasSeedProject() {
    return listProjects().some(function (p) {
      return p && p.isSeed
    })
  }

  global.StoryStore = {
    PREFIX: PREFIX,
    uid: uid,
    listProjects: listProjects,
    getProject: getProject,
    upsertProject: upsertProject,
    deleteProject: deleteProject,
    createProject: createProject,
    getQueue: getQueue,
    saveQueue: saveQueue,
    getMeta: getMeta,
    setMeta: setMeta,
    ensureSeed: ensureSeed,
    clearSeedProjects: clearSeedProjects,
    hasSeedProject: hasSeedProject,
  }
})(typeof window !== 'undefined' ? window : globalThis)
