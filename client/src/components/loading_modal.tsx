import './loading_modal.css';


export default function LoadingModal({isOpen, description}: {isOpen: boolean, description: string}) {
    if (!isOpen) return null;
    return (
        <div className="modal modal-open" role="status">
            <div className="modal-content">
                <div className="spinner"></div>
                <p>{description}</p>
            </div>
        </div>
    );
}