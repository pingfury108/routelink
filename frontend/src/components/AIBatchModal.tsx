import { useState } from 'react'
import { aiApi } from '../api'
import { useToast } from './Toast'

interface AIBatchModalProps<T> {
  title: string
  formType: string
  placeholder: string
  parseItems: (values: Record<string, unknown>) => T[]
  renderPreviewItem: (item: T, onDelete: () => void) => React.ReactNode
  onCreateOne: (item: T) => Promise<void>
  onDone: () => void
  onClose: () => void
}

export function AIBatchModal<T,>({
  title, formType, placeholder,
  parseItems, renderPreviewItem, onCreateOne, onDone, onClose,
}: AIBatchModalProps<T>) {
  const { toast } = useToast()
  const [step, setStep] = useState<'input' | 'preview' | 'saving'>('input')
  const [text, setText] = useState('')
  const [items, setItems] = useState<T[]>([])
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [parsing, setParsing] = useState(false)

  const handleParse = async () => {
    if (!text.trim()) { toast('请输入内容', 'error'); return }
    setParsing(true)
    try {
      const res = await aiApi.parseForm({ form_type: formType, text, context: { locale: 'zh-CN', timezone: 'Asia/Shanghai' } })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const parsed = parseItems((res as any)?.values || {})
      if (!parsed || parsed.length === 0) {
        toast('未解析到有效数据，请调整输入', 'error')
        return
      }
      setItems(parsed)
      setStep('preview')
    } catch {
      toast('AI 解析失败', 'error')
    } finally {
      setParsing(false)
    }
  }

  const handleConfirm = async () => {
    setStep('saving')
    setProgress({ done: 0, total: items.length })
    let failed = 0
    for (let i = 0; i < items.length; i++) {
      try {
        await onCreateOne(items[i])
      } catch {
        failed++
      }
      setProgress({ done: i + 1, total: items.length })
    }
    const success = items.length - failed
    if (failed === 0) toast(`成功添加 ${success} 条`, 'success')
    else toast(`${success} 成功，${failed} 失败`, 'info')
    onDone()
    onClose()
  }

  return (
    <div className="modal modal-open">
      <div className="modal-box w-11/12 max-w-2xl">
        <h3 className="font-bold text-lg">{title}</h3>

        {step === 'input' && (
          <div className="space-y-4 mt-4">
            <p className="text-sm text-base-content/70">粘贴信息（支持任意格式，AI 自动解析）</p>
            <textarea
              className="textarea textarea-bordered w-full h-40"
              placeholder={placeholder}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="modal-action">
              <button className="btn" onClick={onClose}>取消</button>
              <button className="btn btn-primary" onClick={handleParse} disabled={parsing}>
                {parsing ? <><span className="loading loading-spinner loading-sm"></span>解析中...</> : 'AI 解析'}
              </button>
            </div>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-4 mt-4">
            <p className="text-sm text-base-content/70">共解析 {items.length} 条，确认后批量创建</p>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {items.map((item, idx) => (
                <div key={idx}>
                  {renderPreviewItem(item, () => setItems((prev) => prev.filter((_, i) => i !== idx)))}
                </div>
              ))}
            </div>
            <div className="modal-action">
              <button className="btn" onClick={() => setStep('input')}>重新输入</button>
              <button className="btn btn-primary" onClick={handleConfirm} disabled={items.length === 0}>
                确认批量添加（{items.length} 条）
              </button>
            </div>
          </div>
        )}

        {step === 'saving' && (
          <div className="flex flex-col items-center gap-4 py-8">
            <span className="loading loading-spinner loading-lg"></span>
            <p className="text-sm">正在添加... {progress.done} / {progress.total}</p>
            <progress className="progress progress-primary w-56" value={progress.done} max={progress.total}></progress>
          </div>
        )}
      </div>
      {step !== 'saving' && <div className="modal-backdrop" onClick={onClose}></div>}
    </div>
  )
}
