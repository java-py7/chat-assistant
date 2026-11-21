import React from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { AlertCircle } from "lucide-react";

interface NoticeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  buttonText?: string;
}

export function NoticeDialog({
  isOpen,
  onClose,
  title,
  description,
  buttonText = "Understood",
}: NoticeDialogProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-neutral-400 shrink-0" />
          <span>{title}</span>
        </div>
      }
      description={description}
      maxWidth="sm"
    >
      <div className="flex items-center justify-end pt-4">
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={onClose}
        >
          {buttonText}
        </Button>
      </div>
    </Modal>
  );
}
