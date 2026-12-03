import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export default function Toast({ toast, onClose }) {
  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />,
    info: <Info className="w-5 h-5 text-blue-500 shrink-0" />,
  };

  const borders = {
    success: 'border-emerald-200 bg-white text-slate-800 shadow-lg shadow-emerald-500/10',
    warning: 'border-amber-200 bg-white text-slate-800 shadow-lg shadow-amber-500/10',
    error: 'border-rose-200 bg-white text-slate-800 shadow-lg shadow-rose-500/10',
    info: 'border-blue-200 bg-white text-slate-800 shadow-lg shadow-blue-500/10',
  };

  // The live region is always mounted (empty and zero-size when there is no toast)
  // so screen readers reliably announce each new message.
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-6 right-6 z-50 transition-all duration-300 transform translate-y-0 opacity-100 max-w-md"
    >
      {toast && (
        <div
          className={`flex items-start gap-3 p-4 rounded-xl border ${borders[toast.type] || borders.info}`}
        >
          {icons[toast.type] || icons.info}
          <div className="flex-1 pr-2">
            <p className="text-sm font-medium leading-snug">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors p-1"
            aria-label="Close notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

