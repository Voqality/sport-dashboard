/** Texte d'un PDF, d'un document Word ou d'une photo. Tout se passe sur l'appareil, sans service payant. */
export async function extractText(file: File, onProgress: (percent: number) => void): Promise<string> {
  const name = file.name.toLowerCase()
  if (file.type.startsWith('image/')) return ocr(file, onProgress)
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return pdf(file)
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth')
    return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value.replace(/\n{2,}/g, '\n')
  }
  if (name.endsWith('.txt') || file.type === 'text/plain') return file.text()
  throw new Error('Format non pris en charge. Utilisez un PDF, un fichier .docx, un texte ou une photo.')
}

async function pdf(file: File): Promise<string> {
  // version « legacy » : la seule qui fonctionne sur les iPhone un peu anciens
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() })
  const doc = await task.promise
  const pages: string[] = []
  for (let i = 1; i <= Math.min(doc.numPages, 20); i++) {
    const { items } = await (await doc.getPage(i)).getTextContent()
    let out = '', y: number | null = null
    for (const it of items) {
      if (!('str' in it)) continue
      const ny = it.transform[5] as number
      if (y !== null && Math.abs(ny - y) > 2 && !out.endsWith('\n')) out += '\n'
      out += it.str + (it.hasEOL ? '\n' : ''); y = ny
    }
    pages.push(out)
  }
  await task.destroy()
  return pages.join('\n')
}

async function ocr(file: File, onProgress: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const w = await createWorker('fra', 1, {
    workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr', workerBlobURL: false,
    logger: (m) => { if (m.status === 'recognizing text') onProgress(Math.round(m.progress * 100)) },
  })
  try { return (await w.recognize(file)).data.text } finally { await w.terminate() }
}
