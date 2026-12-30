import { Mic, Plus, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { QuestionPanel } from './components/QuestionPanel';
import { QuestionTabs } from './components/QuestionTabs';
import { RecordModal, type RecordSavePayload } from './components/RecordModal';
import { SettingsModal } from './components/SettingsModal';
import { Button } from './components/ui/Button';
import { useInterviewLibrary } from './hooks/useInterviewLibrary';
import { useAppStore } from './store/useAppStore';

export function App() {
  const activeQuestionId = useAppStore((s) => s.activeQuestionId);
  const selectedResponseId = useAppStore((s) => s.selectedResponseId);
  const checkedResponseIds = useAppStore((s) => s.checkedResponseIds);

  const setActiveQuestionId = useAppStore((s) => s.setActiveQuestionId);
  const setSelectedResponseId = useAppStore((s) => s.setSelectedResponseId);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const toggleResponseChecked = useAppStore((s) => s.toggleResponseChecked);
  const selectAllUnstarred = useAppStore((s) => s.selectAllUnstarred);
  const clearCheckedResponses = useAppStore((s) => s.clearCheckedResponses);
  const setCheckedResponseIds = useAppStore((s) => s.setCheckedResponseIds);

  const [recordMode, setRecordMode] = useState<'question' | 'edit-question' | 'response' | null>(
    null,
  );

  const {
    questions,
    responses,
    libraryError,
    addQuestion,
    renameQuestion,
    replaceQuestionMedia,
    removeQuestion,
    addResponse,
    renameResponse,
    toggleStar,
    removeResponses,
  } = useInterviewLibrary(activeQuestionId);

  const activeQuestion =
    questions.find((q) => q.id === activeQuestionId) ?? questions[0] ?? null;

  useEffect(() => {
    if (!activeQuestionId && questions.length > 0) {
      setActiveQuestionId(questions[0].id);
    } else if (
      activeQuestionId &&
      questions.length > 0 &&
      !questions.some((q) => q.id === activeQuestionId)
    ) {
      setActiveQuestionId(questions[0].id);
    } else if (questions.length === 0 && activeQuestionId !== null) {
      setActiveQuestionId(null);
    }
  }, [questions, activeQuestionId, setActiveQuestionId]);

  const handleSaveRecording = async (payload: RecordSavePayload) => {
    if (recordMode === 'question') {
      const created = await addQuestion({
        title: payload.title || 'Untitled Question',
        hasVideo: payload.hasVideo,
        mediaBlob: payload.blob,
        mimeType: payload.mimeType,
        durationMs: payload.durationMs,
      });
      setActiveQuestionId(created.id);
    } else if (recordMode === 'edit-question' && activeQuestion) {
      await replaceQuestionMedia(activeQuestion.id, {
        title: payload.title,
        hasVideo: payload.hasVideo,
        mediaBlob: payload.blob,
        mimeType: payload.mimeType,
        durationMs: payload.durationMs,
      });
    } else if (recordMode === 'response' && activeQuestion) {
      const created = await addResponse({
        questionId: activeQuestion.id,
        label: payload.label,
        hasVideo: payload.hasVideo,
        mediaBlob: payload.blob,
        mimeType: payload.mimeType,
        durationMs: payload.durationMs,
      });
      setSelectedResponseId(created.id);
    }
  };

  const handleDeleteQuestion = async () => {
    if (!activeQuestion) return;
    await removeQuestion(activeQuestion.id);
  };

  const handleDeleteSelectedResponses = async () => {
    if (checkedResponseIds.length === 0) return;
    await removeResponses(checkedResponseIds);
    if (selectedResponseId && checkedResponseIds.includes(selectedResponseId)) {
      setSelectedResponseId(null);
    }
    setCheckedResponseIds([]);
  };

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      <Header
        onNewQuestion={() => setRecordMode('question')}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {libraryError && (
        <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200 sm:px-6">
          {libraryError}
        </div>
      )}

      {questions.length > 0 && (
        <QuestionTabs
          questions={questions}
          activeQuestionId={activeQuestion?.id ?? null}
          onSelectQuestion={setActiveQuestionId}
          onNewQuestion={() => setRecordMode('question')}
        />
      )}

      <main className="flex flex-1 flex-col">
        {activeQuestion ? (
          <QuestionPanel
            question={activeQuestion}
            responses={responses}
            selectedResponseId={selectedResponseId}
            checkedResponseIds={checkedResponseIds}
            onRenameQuestion={(title) => renameQuestion(activeQuestion.id, title)}
            onRerecordQuestion={() => setRecordMode('edit-question')}
            onDeleteQuestion={handleDeleteQuestion}
            onCreateResponse={() => setRecordMode('response')}
            onSelectResponse={setSelectedResponseId}
            onRenameResponse={(id, label) => renameResponse(id, label)}
            onToggleStar={(id) => void toggleStar(id)}
            onToggleCheck={toggleResponseChecked}
            onSelectAllUnstarred={() => selectAllUnstarred(responses)}
            onClearSelection={clearCheckedResponses}
            onDeleteSelected={() => void handleDeleteSelectedResponses()}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
              <Mic className="h-8 w-8" />
            </div>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight text-zinc-100">
              Ready to practice your interviews?
            </h2>
            <p className="mt-2 max-w-md text-sm text-zinc-400">
              Add your first interview question with audio (and optional video). Each question gets
              its own tab where you can record, star, and review responses.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button variant="primary" size="lg" onClick={() => setRecordMode('question')}>
                <Plus className="h-4 w-4" />
                Record First Question
              </Button>
              <Button variant="outline" size="lg" onClick={() => setSettingsOpen(true)}>
                <Settings className="h-4 w-4" />
                Configure Mic & Camera
              </Button>
            </div>
          </div>
        )}
      </main>

      <RecordModal
        open={recordMode !== null}
        onOpenChange={(open) => {
          if (!open) setRecordMode(null);
        }}
        mode={recordMode ?? 'question'}
        questionTitle={activeQuestion?.title}
        question={
          recordMode === 'response' || recordMode === 'edit-question' ? activeQuestion : null
        }
        onSave={handleSaveRecording}
      />

      <SettingsModal />
    </div>
  );
}

export default App;
