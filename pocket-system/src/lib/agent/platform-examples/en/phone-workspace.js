/**
 * The phone controls a project workspace that lives on the node.
 * Files stay in the node directory. The phone shows the same names and a snapshot.
 * The node asks for a photo by posting a todo. It does not dial the phone.
 * Do not copy the project onto the phone. Do not invent peer origins.
 */
function listRoundFiles(snapshot) {
  const files = snapshot && Array.isArray(snapshot.files) ? snapshot.files : []
  if (!files.length) throw new Error('No changes this round yet')
  return files
}

void listRoundFiles
