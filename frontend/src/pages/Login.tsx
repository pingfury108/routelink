import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'

export function Login() {
  const navigate = useNavigate()
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const res = await api.post<{ valid: boolean }>('/auth/validate', { key })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((res as any).valid) {
        localStorage.setItem('admin-key', key)
        navigate('/')
      } else {
        setError('密钥无效')
      }
    } catch (err) {
      setError('验证失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-base-200">
      <div className="card w-96 bg-base-100 shadow-xl">
        <div className="card-body">
          <h2 className="card-title text-2xl font-bold text-center">RouteLink</h2>
          <p className="text-center text-base-content/70">房间调度管理系统</p>

          <form onSubmit={handleSubmit} className="mt-4">
            <div className="form-control">
              <label className="label">
                <span className="label-text">管理密钥</span>
              </label>
              <input
                type="password"
                className="input input-bordered"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="请输入管理密钥"
                required
              />
            </div>

            {error && (
              <div className="alert alert-error mt-4">
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary w-full mt-4"
              disabled={loading}
            >
              {loading ? <span className="loading loading-spinner"></span> : '登录'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
