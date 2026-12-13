import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  inputLabel?: string;
  inputPlaceholder?: string;
  inputRequired?: boolean;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
  confirm: (options: ConfirmOptions) => Promise<{ confirmed: boolean; inputValue?: string }>;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (res: { confirmed: boolean; inputValue?: string }) => void;
  } | null>(null);
  const [modalInput, setModalInput] = useState('');
  const [modalError, setModalError] = useState('');

  const showToast = useCallback((message: string, type: ToastType = 'success') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    setModalInput('');
    setModalError('');
    return new Promise<{ confirmed: boolean; inputValue?: string }>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const handleConfirmClose = (confirmed: boolean) => {
    if (!confirmState) return;
    if (confirmed && confirmState.options.inputLabel && confirmState.options.inputRequired && !modalInput.trim()) {
      setModalError('Please enter a reason before continuing.');
      return;
    }
    confirmState.resolve({ confirmed, inputValue: modalInput.trim() });
    setConfirmState(null);
  };

  return (
    <ToastContext.Provider value={{ showToast, confirm }}>
      {children}

      {/* Toast stack */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-2xl shadow-lg border bg-white text-[#1A1A1A] transition-all duration-200 ${
              t.type === 'success'
                ? 'border-[#0B7A45]/30'
                : t.type === 'error'
                ? 'border-[#DC2626]/30'
                : 'border-[#E5E7EB]'
            }`}
          >
            {t.type === 'success' && <CheckCircle2 className="w-5 h-5 text-[#0B7A45] shrink-0 mt-0.5" />}
            {t.type === 'error' && <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />}
            {t.type === 'info' && <Info className="w-5 h-5 text-[#0B7A45] shrink-0 mt-0.5" />}
            <p className="text-sm font-medium flex-1 leading-snug">{t.message}</p>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-[#6B7280] hover:text-[#1A1A1A] p-0.5"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Confirm Modal */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-[#E5E7EB] shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-[#1A1A1A] mb-2">{confirmState.options.title}</h3>
            <p className="text-sm text-[#6B7280] leading-relaxed mb-4">{confirmState.options.message}</p>

            {confirmState.options.inputLabel && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-[#1A1A1A] mb-1.5">
                  {confirmState.options.inputLabel}
                </label>
                <textarea
                  rows={3}
                  value={modalInput}
                  onChange={(e) => {
                    setModalInput(e.target.value);
                    setModalError('');
                  }}
                  placeholder={confirmState.options.inputPlaceholder || 'Enter details...'}
                  className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-sm text-[#1A1A1A] focus:outline-none focus:border-[#0B7A45]"
                />
                {modalError && <p className="text-xs text-[#DC2626] mt-1">{modalError}</p>}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 mt-2">
              <button
                type="button"
                onClick={() => handleConfirmClose(false)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E5E7EB] text-sm font-semibold text-[#1A1A1A] hover:bg-gray-50 transition-colors whitespace-nowrap"
              >
                {confirmState.options.cancelLabel || 'Go Back'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmClose(true)}
                className={`min-h-[48px] px-5 rounded-xl text-sm font-semibold text-white transition-colors whitespace-nowrap ${
                  confirmState.options.variant === 'danger'
                    ? 'bg-[#DC2626] hover:bg-red-700'
                    : 'bg-[#0B7A45] hover:bg-[#065F36]'
                }`}
              >
                {confirmState.options.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
