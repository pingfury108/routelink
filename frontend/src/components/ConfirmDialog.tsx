import { createContext, useCallback, useContext, useState } from 'react'

interface ConfirmOptions {
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
}

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>
}

const ConfirmContext = createContext<ConfirmContextValue>({
  confirm: () => Promise.resolve(false),
})

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setState({ ...options, resolve })
    })
  }, [])

  const handleClose = (result: boolean) => {
    state?.resolve(result)
    setState(null)
  }

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}
      {state && (
        <div className="modal modal-open" style={{ zIndex: 9999 }}>
          <div className="modal-box max-w-sm">
            <p className="py-2">{state.message}</p>
            <div className="modal-action">
              <button className="btn btn-sm" onClick={() => handleClose(false)}>
                {state.cancelText ?? '取消'}
              </button>
              <button
                className={`btn btn-sm ${state.danger ? 'btn-error' : 'btn-primary'}`}
                onClick={() => handleClose(true)}
              >
                {state.confirmText ?? '确定'}
              </button>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => handleClose(false)}></div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConfirm() {
  return useContext(ConfirmContext)
}
