import { Mic, Plus, Settings, Upload } from 'lucide-react';
import { Button } from './ui/Button';

interface HeaderProps {
  onNewQuestion: () => void;
  onImportQuestion: () => void;
  onOpenSettings: () => void;
}

export function Header({ onNewQuestion, onImportQuestion, onOpenSettings }: HeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-800/80 bg-zinc-950/90 px-4 sm:px-6 backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-md shadow-indigo-950/50">
          <Mic className="h-4 w-4 text-white" />
        </div>
        <div>
          <h1 className="text-sm font-semibold tracking-tight text-zinc-100 sm:text-base">
            InterviewPrep Studio
          </h1>
          <p className="hidden text-[11px] text-zinc-400 sm:block">
            Record questions, practice responses, and review your best takes
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={onImportQuestion}>
          <Upload className="h-4 w-4" />
          <span className="hidden sm:inline">Import</span>
        </Button>
        <Button variant="primary" size="sm" onClick={onNewQuestion}>
          <Plus className="h-4 w-4" />
          <span>Add Question</span>
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onOpenSettings}
          aria-label="Open media settings"
        >
          <Settings className="h-4 w-4" />
          <span className="hidden sm:inline">Settings</span>
        </Button>
      </div>
    </header>
  );
}
