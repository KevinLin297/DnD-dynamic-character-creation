import React from "react";
import { BiX } from "react-icons/bi";
import "./popup_modal.css";

interface PopupModalProps {
	isOpen: boolean;
	isSuccess: boolean;
	message: string;
	onClose: () => void;
	title?: string;
	variant?: "status" | "roll";
	actions?: React.ReactNode;
	footer?: React.ReactNode;
}

const PopupModal: React.FC<PopupModalProps> = ({ isOpen, isSuccess, message, onClose, title, variant = "status", actions, footer }) => {
	if (!isOpen) return null;

	return (
		<div
			className="popup-overlay"
			role="presentation"
			onClick={onClose}
		>
			<div
				className={`popup-modal ${variant === "roll" ? "popup-modal--roll" : isSuccess ? "popup-modal--success" : "popup-modal--failure"}`}
				role="dialog"
				aria-modal="true"
				aria-labelledby="popup-modal-title"
				onClick={(e) => e.stopPropagation()}
			>
				<button
					type="button"
					aria-label="Close popup"
					onClick={onClose}
					className="popup-modal__close"
				>
					<BiX />
				</button>

				<h3 id="popup-modal-title" className="popup-modal__title">
					{title || (isSuccess ? "Success" : "Failure")}
				</h3>

				{message && <p className="popup-modal__message">{message}</p>}
				{actions && <div className="popup-modal__actions">{actions}</div>}
				{footer && <div className="popup-modal__footer">{footer}</div>}
			</div>
		</div>
	);
};

export default PopupModal;
