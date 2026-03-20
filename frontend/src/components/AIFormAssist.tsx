import { useState } from 'react'
import { aiApi, type FormAssistOption } from '../api'
import { useToast } from './Toast'

type AIFormAssistProps = {
  formType: string
  options?: Record<string, FormAssistOption[]>
  onApply: (values: Record<string, unknown>) => void
}

const formTypePlaceholder: Record<string, string> = {
  hotel_create: '例如：上海虹桥附近，酒店名星海酒店，联系人王经理 138xxxx，状态启用',
  hotel_update: '例如：酒店改名为星海国际，联系人改为李经理，电话139xxxx',
  route_upsert: '例如：华东5天，途径上海-苏州-杭州；第1天上海住1晚，第2天苏州住1晚...',
  coordinator_upsert: '例如：新增计调张三，电话138xxxx，在职',
  tour_group_create: '例如：3月19日团A，路线华东5天，计调张三，司机李四138xxxx，30人',
  tour_group_update: '例如：团A计调改为王五，司机电话改为139xxxx，人数调整到28',
  room_requirement_update: '例如：标准间，需求3间，备注尽量同楼层',
  room_booking_upsert: '例如：预订杭州星海酒店大床房2间，确认号ABC123，联系人赵经理139xxxx',
  room_type_upsert: '例如：新增豪华双床房，基础价42000分，容纳2人',
  seasonal_price_set: '例如：7月价格设为56000分',
}

export function AIFormAssist({ formType, options, onApply }: AIFormAssistProps) {
  const { toast } = useToast()
  const [showModal, setShowModal] = useState(false)
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{
    values: Record<string, unknown>
    missing_fields: string[]
    confidence: number
    warnings: string[]
  } | null>(null)

  const handleParse = async () => {
    if (!text.trim()) {
      toast('请先输入描述内容', 'error')
      return
    }
    setLoading(true)
    try {
      const res = await aiApi.parseForm({
        form_type: formType,
        text,
        context: {
          locale: 'zh-CN',
          timezone: 'Asia/Shanghai',
          options,
        },
      })
      setResult(res)
    } catch (err) {
      toast('AI 解析失败', 'error')
      setResult(null)
    } finally {
      setLoading(false)
    }
  }

  const handleApply = () => {
    if (!result) return
    onApply(result.values)
    setShowModal(false)
    toast('已应用 AI 建议值', 'success')
  }

  return (
    <>
      <button className="btn btn-sm btn-outline" type="button" onClick={() => setShowModal(true)}>
        AI 辅助填写
      </button>

      {showModal && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-2xl">
            <h3 className="font-bold text-lg">AI 辅助填写</h3>
            <p className="text-xs text-base-content/70 mt-1">输入自然语言，AI 会提取并匹配表单字段。</p>

            <div className="form-control mt-4">
              <textarea
                className="textarea textarea-bordered h-32"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={formTypePlaceholder[formType] || '请输入描述文本'}
              />
            </div>

            {result && (
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex flex-wrap gap-2">
                  <span className="badge badge-ghost">置信度 {(result.confidence * 100).toFixed(0)}%</span>
                  <span className="badge badge-ghost">提取字段 {Object.keys(result.values).length} 个</span>
                  <span className={`badge ${result.missing_fields.length ? 'badge-warning' : 'badge-success'}`}>
                    缺失必填 {result.missing_fields.length}
                  </span>
                </div>
                {result.missing_fields.length > 0 && (
                  <div className="text-warning">缺失字段：{result.missing_fields.join('、')}</div>
                )}
                {result.warnings.length > 0 && (
                  <div className="text-xs text-base-content/70">提示：{result.warnings.join('；')}</div>
                )}
                <pre className="bg-base-200 rounded p-3 overflow-x-auto text-xs">{JSON.stringify(result.values, null, 2)}</pre>
              </div>
            )}

            <div className="modal-action">
              <button className="btn" type="button" onClick={() => setShowModal(false)}>关闭</button>
              <button className="btn btn-outline" type="button" onClick={handleParse} disabled={loading}>
                {loading ? '解析中...' : '解析'}
              </button>
              <button className="btn btn-primary" type="button" onClick={handleApply} disabled={!result}>
                应用到表单
              </button>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setShowModal(false)}></div>
        </div>
      )}
    </>
  )
}
