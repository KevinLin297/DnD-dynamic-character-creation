import './loading_modal.css';


export default function LoadingModal({isOpen, description}: {isOpen: boolean, description: string}) {
    return (
        <div className={`modal ${isOpen ? 'modal-open' : ''}`}>
            <div className="modal-content">
                <div className="spinner"></div>
                <p>{description}</p>
            </div>
        </div>
    );
}