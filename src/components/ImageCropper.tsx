import { useEffect, useRef, useState, type PointerEvent } from 'react'

type Props = {
  file: File
  aspect?: number
  outputWidth?: number
  outputHeight?: number
  title?: string
  onCancel: () => void
  onComplete: (file: File) => void
}

export default function ImageCropper({ file, aspect = 1, outputWidth = 3000, outputHeight = 3000, title = 'Adjust artwork', onCancel, onComplete }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const dragRef = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => { imageRef.current = image; draw() }
    image.onerror = () => setError('This image could not be opened. Try a JPG, PNG or WEBP file.')
    image.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  const draw = () => {
    const canvas = canvasRef.current
    const image = imageRef.current
    if (!canvas || !image) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const boxW = 720
    const boxH = boxW / aspect
    canvas.width = boxW
    canvas.height = boxH
    const base = Math.max(boxW / image.naturalWidth, boxH / image.naturalHeight)
    const scale = base * zoom
    const w = image.naturalWidth * scale
    const h = image.naturalHeight * scale
    ctx.clearRect(0, 0, boxW, boxH)
    ctx.fillStyle = '#090b12'
    ctx.fillRect(0, 0, boxW, boxH)
    ctx.drawImage(image, (boxW - w) / 2 + offset.x, (boxH - h) / 2 + offset.y, w, h)
  }

  useEffect(() => { draw() }, [zoom, offset.x, offset.y, aspect])

  const finish = async () => {
    const image = imageRef.current
    if (!image) return
    setBusy(true); setError('')
    try {
      const canvas = document.createElement('canvas')
      canvas.width = outputWidth
      canvas.height = outputHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Your browser could not prepare this image.')
      const base = Math.max(outputWidth / image.naturalWidth, outputHeight / image.naturalHeight)
      const scale = base * zoom
      const sx = (image.naturalWidth - outputWidth / scale) / 2 - offset.x / scale
      const sy = (image.naturalHeight - outputHeight / scale) / 2 - offset.y / scale
      ctx.drawImage(image, sx, sy, outputWidth / scale, outputHeight / scale, 0, 0, outputWidth, outputHeight)
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Image export failed.')), 'image/jpeg', 0.92))
      const clean = file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]/gi, '_') + '-cropped.jpg'
      onComplete(new File([blob], clean, { type: 'image/jpeg', lastModified: Date.now() }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not crop this image.')
      setBusy(false)
    }
  }

  const pointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { x: event.clientX, y: event.clientY, cx: offset.x, cy: offset.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const pointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return
    const scale = 720 / event.currentTarget.clientWidth
    setOffset({ x: dragRef.current.cx + (event.clientX - dragRef.current.x) * scale, y: dragRef.current.cy + (event.clientY - dragRef.current.y) * scale })
  }
  const pointerUp = () => { dragRef.current = null }

  return <div className="image-crop-backdrop" role="dialog" aria-modal="true" aria-label={title}>
    <section className="image-crop-dialog">
      <header><div><span>IMAGE EDITOR</span><h2>{title}</h2><p>Drag to reposition · Zoom to fit the frame</p></div><button type="button" onClick={onCancel} aria-label="Close crop editor">×</button></header>
      <canvas ref={canvasRef} className="image-crop-canvas" style={{ aspectRatio: String(aspect) }} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} />
      <label className="image-crop-zoom">Zoom <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={event => setZoom(Number(event.target.value))} /><span>{Math.round(zoom * 100)}%</span></label>
      <div className="image-crop-meta">Output: {outputWidth} × {outputHeight}px · JPG</div>
      {error && <p className="auth-message auth-error">{error}</p>}
      <footer><button type="button" className="outline-small" onClick={onCancel} disabled={busy}>Cancel</button><button type="button" className="primary-btn" onClick={() => void finish()} disabled={busy}>{busy ? 'Preparing image…' : 'Crop & use image'}</button></footer>
    </section>
  </div>
}
