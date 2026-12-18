/**
 * Sepzok platform example: multi-staff login on a peer app
 * Source of truth for Agent tool read_platform_example id=peer-staff-login
 *
 * Staff accounts live in the light app's own storage on the claimed SaaS peer.
 * Host account login and settings self-host connect are out of scope here.
 */

var STAFF_KEY = 'peer-staff:v1'

function loadStaff() {
  try {
    var raw = localStorage.getItem(STAFF_KEY)
    var o = raw ? JSON.parse(raw) : { users: [] }
    return Array.isArray(o.users) ? o.users : []
  } catch (e) {
    return []
  }
}

function saveStaff(users) {
  localStorage.setItem(STAFF_KEY, JSON.stringify({ users: users }))
}

function addStaff(name, pin) {
  var n = String(name || '').trim().slice(0, 32)
  var p = String(pin || '').trim()
  if (!n || !/^\d{4,8}$/.test(p)) throw new Error('Staff name and a 4–8 digit PIN')
  var users = loadStaff()
  if (users.some(function (u) { return u.name === n })) throw new Error('Staff member already exists')
  users.push({ name: n, pin: p })
  saveStaff(users)
  return n
}

function staffLogin(name, pin) {
  var hit = loadStaff().find(function (u) {
    return u.name === String(name || '').trim() && u.pin === String(pin || '').trim()
  })
  if (!hit) throw new Error('Staff sign-in failed')
  sessionStorage.setItem('peer-staff:session', hit.name)
  return hit.name
}
