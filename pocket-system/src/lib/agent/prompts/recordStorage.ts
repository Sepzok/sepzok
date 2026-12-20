// Short independent examples. The host grants only the operations used by the app.
export const RECORD_METHOD_EXAMPLES = `const items = await records.list() // Use render(items). A parameter named records hides the API in callbacks.
const save = records.prepareAdd({ title, detail })
await save()
await records.add({ title, amount })
await records.update(item, { done: !item.done })
await records.remove(item)
await records.state.set('progress', n)
const progress = await records.state.get('progress', 0)
// settings and drafts: same get/set/remove. cache: memory only. Focus on user action, omit autofocus in sandbox.
// Pass File directly. records.remove cleans up attachments. files.save is for independent files only.
const photo = await records.files.pick({ type: 'image' })
if (photo) await records.add({ title, attachments: [photo] })
const url = await records.files.url(item.attachments[0]) // release(url) on disposal`
