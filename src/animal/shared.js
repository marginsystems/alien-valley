// A single shared body for a group. Keep the Worker construction at each
// call site so the bundler can see the literal script name.
export async function growShared(worker, seed, signal) {
  let cancel
  try {
    return await new Promise((resolve, reject) => {
      cancel = () => reject(signal.reason)
      if (signal?.aborted) { cancel(); return }
      signal?.addEventListener('abort', cancel, {once: true})
      worker.onmessage = e => resolve(e.data)
      worker.onerror = e => reject(new Error(e.message))
      worker.onmessageerror = () => reject(new Error('Could not read the animal body'))
      worker.postMessage(seed)
    })
  } finally {
    signal?.removeEventListener('abort', cancel)
    worker.terminate()
  }
}
