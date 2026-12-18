package app.sepzok.runtime.studio

/**
 * Nested `/live/` iframe is sandboxed without the same-origin flag, so native
 * localStorage throws and iframe getUserMedia is denied. Inject the same
 * memory + camera *client* bridges as web srcdoc. Camera *host* (getUserMedia)
 * lives in `/preview-frame`, not here. Keep IIFEs in sync with
 * `src/lib/runtimeStorageBridge.ts` and `src/lib/runtime/cameraBridge.ts`.
 */
object StudioSandboxStorage {
    const val MARK = "__sepzokStorageInjected"
    const val CAMERA_MARK = "__sepzokCameraInjected"

    fun wrapIfHtml(path: String, body: String): String {
        val ext = path.substringAfterLast('.', "").lowercase()
        if (ext != "html" && ext != "htm") return body
        return wrapHtml(body)
    }

    fun wrapHtml(html: String): String {
        var out = html
        if (!out.contains(MARK)) {
            out = injectScript(out, "<script>$IIFE</script>")
        }
        if (!out.contains(CAMERA_MARK)) {
            out = injectScript(out, "<script>$CAMERA_IIFE</script>")
        }
        return out
    }

    private fun injectScript(html: String, script: String): String {
        val head = HEAD_OPEN.find(html)
        if (head != null) {
            val at = head.range.last + 1
            return html.substring(0, at) + script + html.substring(at)
        }
        val root = HTML_OPEN.find(html)
        if (root != null) {
            val at = root.range.last + 1
            return html.substring(0, at) + script + html.substring(at)
        }
        return script + html
    }

    private val HEAD_OPEN = Regex("<head\\b[^>]*>", RegexOption.IGNORE_CASE)
    private val HTML_OPEN = Regex("<html\\b[^>]*>", RegexOption.IGNORE_CASE)

    private const val IIFE =
        "(function(initial){" +
            "if(window.$MARK)return;" +
            "window.$MARK=true;" +
            "function rejectStoredValue(value){" +
            "var text=String(value==null?'':value);" +
            "if(/data:[^;,\\s]{1,120};base64,[A-Za-z0-9+/]{8,}/i.test(text)){" +
            "throw new Error('文件不能放进应用存储。请保存到这台设备。已经写下的，可在设置 → 存储与内存里释放该应用的数据。')}" +
            "}" +
            "var data=Object.assign(Object.create(null),initial||{});" +
            "function persist(method,key,value){" +
            "try{parent.postMessage({source:'sepzap-storage',type:'mutate',method:method,key:key,value:value},'*')}" +
            "catch(err){}" +
            "}" +
            "if(typeof window.addEventListener==='function'){" +
            "window.addEventListener('message',function(event){" +
            "var msg=event.data;" +
            "if(!msg||msg.source!=='sepzap-storage'||msg.type!=='apply')return;" +
            "if(event.source&&window.parent&&event.source!==window.parent)return;" +
            "if(msg.method==='setItem'&&msg.key!=null){rejectStoredValue(msg.value);data[String(msg.key)]=String(msg.value==null?'':msg.value)}" +
            "else if(msg.method==='removeItem'&&msg.key){delete data[String(msg.key)]}" +
            "else if(msg.method==='clear'){data=Object.create(null)}" +
            "else if(msg.method==='replace'&&msg.bag&&typeof msg.bag==='object'){" +
            "var next=Object.assign(Object.create(null),msg.bag);var nextKeys=Object.keys(next);" +
            "for(var ri=0;ri<nextKeys.length;ri++)rejectStoredValue(next[nextKeys[ri]]);data=next}" +
            "});" +
            "}" +
            "var storage={" +
            "get length(){return Object.keys(data).length}," +
            "key:function(index){var keys=Object.keys(data);return index>=0&&index<keys.length?keys[index]:null}," +
            "getItem:function(key){return Object.prototype.hasOwnProperty.call(data,key)?data[key]:null}," +
            "setItem:function(key,value){rejectStoredValue(value);data[String(key)]=String(value);persist('setItem',String(key),String(value))}," +
            "removeItem:function(key){delete data[String(key)];persist('removeItem',String(key))}," +
            "clear:function(){data=Object.create(null);persist('clear')}" +
            "};" +
            "function defineOn(obj){" +
            "try{" +
            "Object.defineProperty(obj,'localStorage',{configurable:true,enumerable:true,get:function(){return storage}});" +
            "return obj.localStorage===storage" +
            "}catch(e){return false}" +
            "}" +
            "function overlayNative(){" +
            "try{" +
            "var native=window.localStorage;" +
            "if(!native)return false;" +
            "native.getItem=function(key){return storage.getItem(key)};" +
            "native.setItem=function(key,value){storage.setItem(key,value)};" +
            "native.removeItem=function(key){storage.removeItem(key)};" +
            "native.clear=function(){storage.clear()};" +
            "native.key=function(index){return storage.key(index)};" +
            "try{Object.defineProperty(native,'length',{configurable:true,get:function(){return storage.length}})}catch(eLen){}" +
            "return true" +
            "}catch(e){return false}" +
            "}" +
            "if(!defineOn(window)){" +
            "try{delete window.localStorage}catch(eDel){}" +
            "if(!defineOn(window)){" +
            "var protoOk=false;" +
            "try{if(window.Window&&window.Window.prototype){protoOk=defineOn(window.Window.prototype)}}catch(eProto){}" +
            "if(!protoOk)overlayNative()" +
            "}" +
            "}" +
            "window.__sepzokLocalStorage=storage;" +
            "})({});"

    /** Keep in sync with `installCameraBridge()` in cameraBridge.ts. */
    private const val CAMERA_IIFE =
        "(function(){" +
            "if(window.$CAMERA_MARK)return;" +
            "window.$CAMERA_MARK=true;" +
            "var pending=Object.create(null);" +
            "var seq=0;" +
            "var listeners=[];" +
            "window.addEventListener('message',function(event){" +
            "var data=event.data;" +
            "if(!data||data.source!=='sepzok-camera')return;" +
            "if(data.type==='frame'){" +
            "var frame=data.frame;" +
            "if(!frame||typeof frame!=='object')return;" +
            "if(typeof frame.dataUrl==='string'||typeof frame.jpeg==='string')return;" +
            "for(var i=0;i<listeners.length;i++){" +
            "try{listeners[i](frame)}catch(err){}" +
            "}" +
            "try{parent.postMessage({source:'sepzok-camera',type:'frame-ack'},'*')}catch(e){}" +
            "return;" +
            "}" +
            "if(data.type!=='response')return;" +
            "var entry=pending[data.id];" +
            "if(!entry)return;" +
            "delete pending[data.id];" +
            "if(data.error)entry.reject(new Error(data.error));" +
            "else entry.resolve(data.result);" +
            "});" +
            "function call(method,params){" +
            "return new Promise(function(resolve,reject){" +
            "var id=++seq;" +
            "pending[id]={resolve:resolve,reject:reject};" +
            "try{" +
            "parent.postMessage({source:'sepzok-camera',type:'request',id:id,method:method,params:params||{}},'*')" +
            "}catch(err){delete pending[id];reject(err)}" +
            "});" +
            "}" +
            "window.sepzok=window.sepzok||{};" +
            "window.sepzok.camera={" +
            "start:function(options){return call('start',options||{})}," +
            "stop:function(){return call('stop')}," +
            "subscribe:function(fn){" +
            "if(typeof fn!=='function')return function(){};" +
            "listeners.push(fn);" +
            "return function(){var idx=listeners.indexOf(fn);if(idx>=0)listeners.splice(idx,1)}" +
            "}" +
            "}" +
            "})();"
}
