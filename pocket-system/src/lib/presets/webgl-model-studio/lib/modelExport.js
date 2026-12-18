/**
 * Sepzok 道具工坊：把积木网格写成 glTF Binary (.glb) / Wavefront OBJ。
 * 不依赖 THREE；调用方传入已展开的顶点。
 */
;(function (root) {
  var GLB_MAGIC = 0x46546c67
  var GLB_JSON = 0x4e4f534a
  var GLB_BIN = 0x004e4942

  function asFloat32(data) {
    if (data instanceof Float32Array) return data
    return new Float32Array(data)
  }

  function asIndex(data, vertexCount) {
    if (!data) return null
    if (data instanceof Uint32Array || data instanceof Uint16Array) return data
    var max = 0
    var i
    for (i = 0; i < data.length; i++) if (data[i] > max) max = data[i]
    if (vertexCount > 65535 || max > 65535) return new Uint32Array(data)
    return new Uint16Array(data)
  }

  function pad4(n) {
    return (n + 3) & ~3
  }

  function minMax3(arr) {
    var min = [Infinity, Infinity, Infinity]
    var max = [-Infinity, -Infinity, -Infinity]
    var i
    for (i = 0; i < arr.length; i += 3) {
      if (arr[i] < min[0]) min[0] = arr[i]
      if (arr[i + 1] < min[1]) min[1] = arr[i + 1]
      if (arr[i + 2] < min[2]) min[2] = arr[i + 2]
      if (arr[i] > max[0]) max[0] = arr[i]
      if (arr[i + 1] > max[1]) max[1] = arr[i + 1]
      if (arr[i + 2] > max[2]) max[2] = arr[i + 2]
    }
    if (!isFinite(min[0])) {
      min = [0, 0, 0]
      max = [0, 0, 0]
    }
    return { min: min, max: max }
  }

  function concatBuffers(chunks) {
    var total = 0
    var i
    for (i = 0; i < chunks.length; i++) total += chunks[i].byteLength
    var out = new Uint8Array(total)
    var offset = 0
    for (i = 0; i < chunks.length; i++) {
      out.set(new Uint8Array(chunks[i].buffer, chunks[i].byteOffset, chunks[i].byteLength), offset)
      offset += chunks[i].byteLength
    }
    return out
  }

  function alignBytes(bytes) {
    var n = pad4(bytes.length)
    if (n === bytes.length) return bytes
    var out = new Uint8Array(n)
    out.set(bytes)
    return out
  }

  /**
   * @param {Array<{
   *   name?: string,
   *   translation?: number[],
   *   rotation?: number[],
   *   scale?: number[],
   *   positions: ArrayLike<number>,
   *   normals?: ArrayLike<number>,
   *   indices?: ArrayLike<number>,
   *   color?: number[],
   *   metalness?: number,
   *   roughness?: number
   * }>} parts
   * @returns {ArrayBuffer}
   */
  function writeGLB(parts) {
    if (!parts || !parts.length) throw new Error('没有可导出的积木')
    var nodes = []
    var meshes = []
    var materials = []
    var accessors = []
    var bufferViews = []
    var binChunks = []
    var binOffset = 0

    function pushView(typed, target) {
      var bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength)
      var aligned = alignBytes(bytes)
      var view = {
        buffer: 0,
        byteOffset: binOffset,
        byteLength: bytes.length,
      }
      if (target) view.target = target
      bufferViews.push(view)
      binChunks.push(aligned)
      binOffset += aligned.length
      return bufferViews.length - 1
    }

    var p
    for (p = 0; p < parts.length; p++) {
      var part = parts[p]
      var pos = asFloat32(part.positions)
      if (pos.length < 9) throw new Error('积木顶点不足：' + (part.name || p))
      var nrm = part.normals ? asFloat32(part.normals) : null
      var idx = asIndex(part.indices, pos.length / 3)
      var color = part.color || [0.72, 0.62, 0.48]
      var posView = pushView(pos, 34962)
      var posBox = minMax3(pos)
      var posAcc = accessors.length
      accessors.push({
        bufferView: posView,
        componentType: 5126,
        count: pos.length / 3,
        type: 'VEC3',
        min: posBox.min,
        max: posBox.max,
      })
      var attrs = { POSITION: posAcc }
      if (nrm && nrm.length === pos.length) {
        var nrmView = pushView(nrm, 34962)
        attrs.NORMAL = accessors.length
        accessors.push({
          bufferView: nrmView,
          componentType: 5126,
          count: nrm.length / 3,
          type: 'VEC3',
        })
      }
      var prim = { attributes: attrs, material: materials.length }
      if (idx && idx.length) {
        var idxView = pushView(idx, 34963)
        prim.indices = accessors.length
        accessors.push({
          bufferView: idxView,
          componentType: idx instanceof Uint32Array ? 5125 : 5123,
          count: idx.length,
          type: 'SCALAR',
        })
      }
      materials.push({
        name: (part.name || 'part') + '-mat',
        pbrMetallicRoughness: {
          baseColorFactor: [color[0], color[1], color[2], 1],
          metallicFactor: typeof part.metalness === 'number' ? part.metalness : 0.05,
          roughnessFactor: typeof part.roughness === 'number' ? part.roughness : 0.7,
        },
        doubleSided: true,
      })
      meshes.push({
        name: part.name || 'part-' + p,
        primitives: [prim],
      })
      var node = {
        name: part.name || 'part-' + p,
        mesh: meshes.length - 1,
      }
      if (part.translation) node.translation = part.translation.slice(0, 3)
      if (part.rotation) node.rotation = part.rotation.slice(0, 4)
      if (part.scale) node.scale = part.scale.slice(0, 3)
      nodes.push(node)
    }

    var bin = concatBuffers(binChunks)
    var json = {
      asset: { version: '2.0', generator: 'Sepzok 道具工坊' },
      scene: 0,
      scenes: [{ name: 'prop', nodes: nodes.map(function (_, i) { return i }) }],
      nodes: nodes,
      meshes: meshes,
      materials: materials,
      accessors: accessors,
      bufferViews: bufferViews,
      buffers: [{ byteLength: bin.byteLength }],
    }
    var jsonText = JSON.stringify(json)
    var jsonBytes = new TextEncoder().encode(jsonText)
    var jsonPad = new Uint8Array(pad4(jsonBytes.length))
    jsonPad.set(jsonBytes)
    for (p = jsonBytes.length; p < jsonPad.length; p++) jsonPad[p] = 0x20

    var binPad = alignBytes(bin)
    var total = 12 + 8 + jsonPad.length + 8 + binPad.length
    var out = new ArrayBuffer(total)
    var view = new DataView(out)
    var u8 = new Uint8Array(out)
    view.setUint32(0, GLB_MAGIC, true)
    view.setUint32(4, 2, true)
    view.setUint32(8, total, true)
    view.setUint32(12, jsonPad.length, true)
    view.setUint32(16, GLB_JSON, true)
    u8.set(jsonPad, 20)
    var binHead = 20 + jsonPad.length
    view.setUint32(binHead, binPad.length, true)
    view.setUint32(binHead + 4, GLB_BIN, true)
    u8.set(binPad, binHead + 8)
    return out
  }

  function writeOBJ(parts) {
    if (!parts || !parts.length) throw new Error('没有可导出的积木')
    var obj = ['# Sepzok 道具工坊', 'mtllib prop.mtl']
    var mtl = ['# Sepzok 道具工坊']
    var vBase = 1
    var p
    for (p = 0; p < parts.length; p++) {
      var part = parts[p]
      var name = (part.name || 'part-' + p).replace(/\s+/g, '_')
      var pos = asFloat32(part.positions)
      var nrm = part.normals ? asFloat32(part.normals) : null
      var idx = part.indices
      var color = part.color || [0.72, 0.62, 0.48]
      var t = part.translation || [0, 0, 0]
      var s = part.scale || [1, 1, 1]
      var q = part.rotation || [0, 0, 0, 1]
      mtl.push('newmtl ' + name)
      mtl.push(
        'Kd ' +
          color[0].toFixed(4) +
          ' ' +
          color[1].toFixed(4) +
          ' ' +
          color[2].toFixed(4),
      )
      mtl.push('Ns 32')
      obj.push('o ' + name)
      obj.push('usemtl ' + name)
      var i
      var count = pos.length / 3
      for (i = 0; i < count; i++) {
        var vx = pos[i * 3]
        var vy = pos[i * 3 + 1]
        var vz = pos[i * 3 + 2]
        var wx = qRotateX(q, vx * s[0], vy * s[1], vz * s[2])
        obj.push(
          'v ' +
            (wx[0] + t[0]).toFixed(6) +
            ' ' +
            (wx[1] + t[1]).toFixed(6) +
            ' ' +
            (wx[2] + t[2]).toFixed(6),
        )
      }
      if (nrm && nrm.length === pos.length) {
        for (i = 0; i < count; i++) {
          var nx = qRotateX(q, nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2])
          obj.push('vn ' + nx[0].toFixed(6) + ' ' + nx[1].toFixed(6) + ' ' + nx[2].toFixed(6))
        }
      }
      function face(a, b, c) {
        if (nrm && nrm.length === pos.length) {
          obj.push(
            'f ' +
              (a + vBase) +
              '//' +
              (a + vBase) +
              ' ' +
              (b + vBase) +
              '//' +
              (b + vBase) +
              ' ' +
              (c + vBase) +
              '//' +
              (c + vBase),
          )
        } else {
          obj.push('f ' + (a + vBase) + ' ' + (b + vBase) + ' ' + (c + vBase))
        }
      }
      if (idx && idx.length) {
        for (i = 0; i + 2 < idx.length; i += 3) face(idx[i], idx[i + 1], idx[i + 2])
      } else {
        for (i = 0; i + 2 < count; i += 3) face(i, i + 1, i + 2)
      }
      vBase += count
    }
    return { obj: obj.join('\n') + '\n', mtl: mtl.join('\n') + '\n' }
  }

  function qRotateX(q, x, y, z) {
    var qx = q[0]
    var qy = q[1]
    var qz = q[2]
    var qw = q[3]
    var ix = qw * x + qy * z - qz * y
    var iy = qw * y + qz * x - qx * z
    var iz = qw * z + qx * y - qy * x
    var iw = -qx * x - qy * y - qz * z
    return [
      ix * qw + iw * -qx + iy * -qz - iz * -qy,
      iy * qw + iw * -qy + iz * -qx - ix * -qz,
      iz * qw + iw * -qz + ix * -qy - iy * -qx,
    ]
  }

  function toDataUrl(buffer, mime) {
    var bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer
    var chunk = 0x8000
    var bin = ''
    var i
    for (i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(
        null,
        bytes.subarray(i, Math.min(i + chunk, bytes.length)),
      )
    }
    return 'data:' + mime + ';base64,' + btoa(bin)
  }

  root.PocketWebGLModelExport = {
    writeGLB: writeGLB,
    writeOBJ: writeOBJ,
    toDataUrl: toDataUrl,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
