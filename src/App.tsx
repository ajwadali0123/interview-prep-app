import { Mic, Plus, Settings, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header';
import { MockInterviewModal, type MockInterviewSavePayload } from './components/MockInterviewModal';
import { MockInterviewPanel } from './components/MockInterviewPanel';
import { QuestionPanel } from './components/QuestionPanel';
import { QuestionTabs } from './components/QuestionTabs';
import { RecordModal, type RecordSavePayload } from './components/RecordModal';
import { SettingsModal } from './components/SettingsModal';
import { Button } from './components/ui/Button';
import { useInterviewLibrary } from './hooks/useInterviewLibrary';
import { transcribeBlobOffline } from './lib/offlineTranscriber';
import { serializeQuestionBundle, triggerBundleDownload } from './lib/questionArchive';
import { useAppStore } from './store/useAppStore';

export function App() {
  const activeView = useAppStore((s) => s.activeView);
  const activeQuestionId = useAppStore((s) => s.activeQuestionId);
  const selectedResponseId = useAppStore((s) => s.selectedResponseId);
  const checkedResponseIds = useAppStore((s) => s.checkedResponseIds);
  const mockInterviewOrderIds = useAppStore((s) => s.mockInterviewOrderIds);
  const selectedMockInterviewId = useAppStore((s) => s.selectedMockInterviewId);
  const checkedMockInterviewIds = useAppStore((s) => s.checkedMockInterviewIds);

  const setActiveView = useAppStore((s) => s.setActiveView);
  const setActiveQuestionId = useAppStore((s) => s.setActiveQuestionId);
  const setSelectedResponseId = useAppStore((s) => s.setSelectedResponseId);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const toggleResponseChecked = useAppStore((s) => s.toggleResponseChecked);
  const selectAllUnstarred = useAppStore((s) => s.selectAllUnstarred);
  const clearCheckedResponses = useAppStore((s) => s.clearCheckedResponses);
  const setCheckedResponseIds = useAppStore((s) => s.setCheckedResponseIds);

  const setMockInterviewOrderIds = useAppStore((s) => s.setMockInterviewOrderIds);
  const setSelectedMockInterviewId = useAppStore((s) => s.setSelectedMockInterviewId);
  const toggleMockInterviewChecked = useAppStore((s) => s.toggleMockInterviewChecked);
  const selectAllUnstarredMockInterviews = useAppStore((s) => s.selectAllUnstarredMockInterviews);
  const clearCheckedMockInterviews = useAppStore((s) => s.clearCheckedMockInterviews);
  const setCheckedMockInterviewIds = useAppStore((s) => s.setCheckedMockInterviewIds);

  const [recordMode, setRecordMode] = useState<'question' | 'edit-question' | 'response' | null>(
    null,
  );
  const [isMockModalOpen, setIsMockModalOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    questions,
    responses,
    mockInterviews,
    libraryError,
    addQuestion,
    renameQuestion,
    replaceQuestionMedia,
    removeQuestion,
    addResponse,
    renameResponse,
    saveResponseNotes,
    saveResponseTranscript,
    importQuestionBundle,
    toggleStar,
    removeResponses,
    addMockInterview,
    renameMockInterview,
    saveMockInterviewNotes,
    saveMockInterviewTranscript,
    toggleMockStar,
    removeMockInterviews,
  } = useInterviewLibrary(activeQuestionId);

  const activeQuestion =
    questions.find((q) => q.id === activeQuestionId) ?? questions[0] ?? null;

  const orderedMockQuestions = useMemo(() => {
    if (mockInterviewOrderIds.length === 0) return questions;
    const map = new Map(questions.map((q) => [q.id, q]));
    return mockInterviewOrderIds.map((id) => map.get(id)!).filter(Boolean);
  }, [questions, mockInterviewOrderIds]);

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
        transcript: payload.transcript,
        hasVideo: payload.hasVideo,
        mediaBlob: payload.blob,
        mimeType: payload.mimeType,
        durationMs: payload.durationMs,
      });
      setSelectedResponseId(created.id);

      if (!payload.transcript) {
        void transcribeBlobOffline(payload.blob)
          .then((text) => {
            if (text.trim()) {
              return saveResponseTranscript(created.id, text);
            }
          })
          .catch(() => {});
      }
    }
  };

  const handleSaveMockInterview = async (payload: MockInterviewSavePayload) => {
    const created = await addMockInterview({
      label: payload.label,
      questionIds: payload.questionIds,
      questionTitles: payload.questionTitles,
      hasVideo: payload.hasVideo,
      mediaBlob: payload.blob,
      mimeType: payload.mimeType,
      durationMs: payload.durationMs,
    });
    setSelectedMockInterviewId(created.id);

    void transcribeBlobOffline(payload.blob)
      .then((text) => {
        if (text.trim()) {
          return saveMockInterviewTranscript(created.id, text);
        }
      })
      .catch(() => {});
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

  const handleDeleteSelectedMockInterviews = async () => {
    if (checkedMockInterviewIds.length === 0) return;
    await removeMockInterviews(checkedMockInterviewIds);
    if (selectedMockInterviewId && checkedMockInterviewIds.includes(selectedMockInterviewId)) {
      setSelectedMockInterviewId(null);
    }
    setCheckedMockInterviewIds([]);
  };

  const handleExportQuestion = async () => {
    if (!activeQuestion) return;
    const bundle = await serializeQuestionBundle(activeQuestion, responses);
    const safeSlug =
      activeQuestion.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'question';
    triggerBundleDownload(`${safeSlug}.interviewprep.json`, bundle);
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const imported = await importQuestionBundle(text);
      setActiveQuestionId(imported.id);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import question file.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      <Header
        onNewQuestion={() => setRecordMode('question')}
        onImportQuestion={() => fileInputRef.current?.click()}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.interviewprep.json,application/json"
        className="hidden"
        aria-label="Import question file"
        onChange={(e) => void handleImportFileChange(e)}
      />

      {(libraryError || importError) && (
        <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200 sm:px-6">
          {libraryError || importError}
        </div>
      )}

      {questions.length > 0 && (
        <QuestionTabs
          questions={questions}
          activeQuestionId={activeQuestion?.id ?? null}
          activeView={activeView}
          onSelectQuestion={setActiveQuestionId}
          onNewQuestion={() => setRecordMode('question')}
          onOpenMockInterview={() =>
            setActiveView(activeView === 'mock-interview' ? 'questions' : 'mock-interview')
          }
        />
      )}

      <main className="flex flex-1 flex-col">
        {questions.length === 0 ? (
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
              <Button variant="outline" size="lg" onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4" />
                Import Question
              </Button>
              <Button variant="outline" size="lg" onClick={() => setSettingsOpen(true)}>
                <Settings className="h-4 w-4" />
                Configure Mic & Camera
              </Button>
            </div>
          </div>
        ) : activeView === 'mock-interview' ? (
          <MockInterviewPanel
            questions={questions}
            orderedQuestionIds={mockInterviewOrderIds}
            onChangeQuestionOrder={setMockInterviewOrderIds}
            mockInterviews={mockInterviews}
            selectedMockInterviewId={selectedMockInterviewId}
            checkedMockInterviewIds={checkedMockInterviewIds}
            onStartMockInterview={() => setIsMockModalOpen(true)}
            onSelectMockInterview={setSelectedMockInterviewId}
            onRenameMockInterview={renameMockInterview}
            onSaveMockInterviewNotes={saveMockInterviewNotes}
            onSaveMockInterviewTranscript={saveMockInterviewTranscript}
            onToggleStar={(id) => void toggleMockStar(id)}
            onToggleCheck={toggleMockInterviewChecked}
            onSelectAllUnstarred={() => selectAllUnstarredMockInterviews(mockInterviews)}
            onClearSelection={clearCheckedMockInterviews}
            onDeleteSelected={() => void handleDeleteSelectedMockInterviews()}
          />
        ) : (
          activeQuestion && (
            <QuestionPanel
              question={activeQuestion}
              responses={responses}
              selectedResponseId={selectedResponseId}
              checkedResponseIds={checkedResponseIds}
              onRenameQuestion={(title) => renameQuestion(activeQuestion.id, title)}
              onRerecordQuestion={() => setRecordMode('edit-question')}
              onExportQuestion={handleExportQuestion}
              onDeleteQuestion={handleDeleteQuestion}
              onCreateResponse={() => setRecordMode('response')}
              onSelectResponse={setSelectedResponseId}
              onRenameResponse={(id, label) => renameResponse(id, label)}
              onSaveNotes={(id, text) => saveResponseNotes(id, text)}
              onSaveTranscript={(id, text) => saveResponseTranscript(id, text)}
              onToggleStar={(id) => void toggleStar(id)}
              onToggleCheck={toggleResponseChecked}
              onSelectAllUnstarred={() => selectAllUnstarred(responses)}
              onClearSelection={clearCheckedResponses}
              onDeleteSelected={() => void handleDeleteSelectedResponses()}
            />
          )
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

      <MockInterviewModal
        open={isMockModalOpen}
        onOpenChange={setIsMockModalOpen}
        orderedQuestions={orderedMockQuestions}
        onSave={handleSaveMockInterview}
      />

      <SettingsModal />
    </div>
  );
}

export default App;
