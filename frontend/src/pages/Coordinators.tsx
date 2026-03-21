import { useState } from 'react'
import { coordinatorsApi, type Coordinator } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'
import { useConfirm } from '../components/ConfirmDialog'
import { AIFormAssist } from '../components/AIFormAssist'
import { AIBatchModal } from '../components/AIBatchModal'

type BatchCoordinatorItem = { name: string; phone?: string }

export function Coordinators() {
  const { toast } = useToast()
  const { confirm } = useConfirm()
  const [coordinators, setCoordinators] = useState<Coordinator[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Coordinator | null>(null)

  const [formData, setFormData] = useState({ name: '', phone: '' })
  const [showAIBatchModal, setShowAIBatchModal] = useState(false)

  useStrictSafeEffect(() => {
    loadCoordinators()
  }, [])

  const loadCoordinators = async () => {
    setLoading(true)
    try {
      const res = await coordinatorsApi.list()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setCoordinators((res as any).data || [])
    } catch (err) {
      console.error('Failed to load coordinators:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editing) {
        await coordinatorsApi.update(editing.id, formData)
      } else {
        await coordinatorsApi.create(formData)
      }
      setShowModal(false)
      setEditing(null)
      setFormData({ name: '', phone: '' })
      loadCoordinators()
    } catch (err) {
      toast('保存失败', 'error')
    }
  }

  const handleEdit = (c: Coordinator) => {
    setEditing(c)
    setFormData({
      name: c.name,
      phone: c.phone || '',
    })
    setShowModal(true)
  }

  const handleDelete = async (id: number) => {
    if (!await confirm({ message: '确定删除该计调人员？', danger: true })) return
    try {
      await coordinatorsApi.delete(id)
      loadCoordinators()
    } catch (err) {
      toast('删除失败', 'error')
    }
  }

  const applyAIForm = (values: Record<string, unknown>) => {
    setFormData((prev) => ({
      ...prev,
      ...(typeof values.name === 'string' ? { name: values.name } : {}),
      ...(typeof values.phone === 'string' ? { phone: values.phone } : {}),
    }))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <h1 className="text-2xl font-bold">计调人员</h1>
        <div className="dropdown dropdown-end w-full sm:w-auto">
          <button tabIndex={0} className="btn btn-primary w-full sm:w-auto">
            添加计调 <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
          </button>
          <ul tabIndex={0} className="dropdown-content menu bg-base-100 rounded-box shadow z-10 w-36 p-1 mt-1">
            <li><button onClick={() => { setEditing(null); setFormData({ name: '', phone: '' }); setShowModal(true) }}>手动添加</button></li>
            <li><button onClick={() => setShowAIBatchModal(true)}>AI 批量添加</button></li>
          </ul>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center"><span className="loading loading-spinner"></span></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table table-zebra">
            <thead>
              <tr>
                <th>姓名</th>
                <th>联系电话</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {coordinators.map((c) => (
                <tr key={c.id}>
                  <td className="font-medium">{c.name}</td>
                  <td>{c.phone || '-'}</td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      <button className="btn btn-xs btn-ghost" onClick={() => handleEdit(c)}>
                        编辑
                      </button>
                      <button className="btn btn-xs btn-error btn-ghost" onClick={() => handleDelete(c.id)}>
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showAIBatchModal && (
        <AIBatchModal<BatchCoordinatorItem>
          title="AI 批量添加计调"
          formType="coordinator_batch"
          placeholder={'例如：\n张三，138xxxx\n李四，139xxxx'}
          parseItems={(values) => (Array.isArray(values.coordinators) ? values.coordinators as BatchCoordinatorItem[] : [])}
          renderPreviewItem={(item, onDelete) => (
            <div className="bg-base-200 rounded-lg p-3 flex justify-between items-center gap-2">
              <div className="font-medium">{item.name} <span className="text-base-content/60 font-normal text-sm">{item.phone ? `· ${item.phone}` : ''}</span></div>
              <button className="btn btn-xs btn-ghost btn-error shrink-0" onClick={onDelete}>删除</button>
            </div>
          )}
          onCreateOne={async (item) => {
            await coordinatorsApi.create({ name: item.name, phone: item.phone || '' })
          }}
          onDone={loadCoordinators}
          onClose={() => setShowAIBatchModal(false)}
        />
      )}

      {showModal && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-md">
            <h3 className="font-bold text-lg">{editing ? '编辑计调' : '添加计调'}</h3>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <AIFormAssist
                formType="coordinator_upsert"
                onApply={applyAIForm}
              />
              <div className="form-control">
                <label className="label"><span className="label-text">姓名 *</span></label>
                <input
                  type="text"
                  className="input input-bordered"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>
              <div className="form-control">
                <label className="label"><span className="label-text">电话</span></label>
                <input
                  type="text"
                  className="input input-bordered"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                />
              </div>
              <div className="modal-action">
                <button type="button" className="btn" onClick={() => setShowModal(false)}>取消</button>
                <button type="submit" className="btn btn-primary">保存</button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setShowModal(false)}></div>
        </div>
      )}
    </div>
  )
}
