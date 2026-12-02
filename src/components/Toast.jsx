import { useApp } from '../context/AppContext';
import Icons from './Icons';

export default function Toast() {
  const { toast, hideToast } = useApp();

  if (!toast.visible) return null;

  const getToastIcon = () => {
    switch (toast.type) {
      case 'success':
        return <Icons.CheckCircle size={18} className="toast-icon success" />;
      case 'warning':
        return <Icons.AlertCircle size={18} className="toast-icon warning" />;
      case 'error':
        return <Icons.AlertCircle size={18} className="toast-icon error" />;
      case 'info':
      default:
        return <Icons.Info size={18} className="toast-icon info" />;
    }
  };

  return (
    <div className={`toast-container ${toast.type}`}>
      <div className="toast-content">
        {getToastIcon()}
        <span className="toast-message">{toast.message}</span>
      </div>
      <button 
        onClick={hideToast}
        className="toast-close-btn"
        aria-label="Dismiss toast"
      >
        <Icons.X size={15} />
      </button>
    </div>
  );
}
