import './loading_modal.css';


export default function LoadingModal({isOpen}: {isOpen: boolean}) {
    return (
        <div className={`modal ${isOpen ? 'modal-open' : ''}`}>
            <div className="modal-content">
                <div className="spinner"></div>
                <p>Generating character...</p>
            </div>
        </div>
    );
}