'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { csrfHeaders } from '@/lib/csrf';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Plus,
  Trash2,
  GripVertical,
  Edit,
  Eye,
  Save,
  FileText,
  ChevronUp,
  ChevronDown,
  Copy,
  ClipboardList,
  MessageSquare
} from 'lucide-react';

import { Loader, BrandLoader } from '@/components/ui/loader';
// Types
interface TranslatableText {
  [languageCode: string]: string;
}

interface QuestionOption {
  id: string;
  value: string;
  label: TranslatableText;
}

interface Question {
  id: string;
  type: 'text' | 'textarea' | 'date' | 'number' | 'radio' | 'checkbox' | 'scale' | 'body_selector';
  order: number;
  required: boolean;
  label: TranslatableText;
  placeholder?: TranslatableText;
  helpText?: TranslatableText;
  options?: QuestionOption[];
  min?: number;
  max?: number;
  minLabel?: TranslatableText;
  maxLabel?: TranslatableText;
  config?: any;
}

interface FormPage {
  id: string;
  order: number;
  title: TranslatableText;
  description?: TranslatableText;
  questions: Question[];
}

interface IntakeFormConfig {
  clientId: string;
  formName: string;
  isActive: boolean;
  defaultLanguage: string;
  supportedLanguages: string[];
  pages: FormPage[];
  createdAt?: string;
  updatedAt?: string;
}

// Question type options
const QUESTION_TYPES = [
  { value: 'text', label: 'Short Text' },
  { value: 'textarea', label: 'Long Text' },
  { value: 'date', label: 'Date' },
  { value: 'number', label: 'Number' },
  { value: 'radio', label: 'Single Choice' },
  { value: 'checkbox', label: 'Multiple Choice' },
  { value: 'scale', label: 'Scale (1-10)' },
  { value: 'body_selector', label: 'Body Pain Selector' },
];

// Generate unique ID
const generateId = () => Math.random().toString(36).substring(2, 9);

export default function MedicalIntakeFormsPage() {
  const router = useRouter();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [clientName, setClientName] = useState('');
  const [config, setConfig] = useState<IntakeFormConfig | null>(null);
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);

  // Intake SMS toggle (stored on the client document, scoped to this practice)
  const [intakeSmsEnabled, setIntakeSmsEnabled] = useState(true);
  const [isSmsSaving, setIsSmsSaving] = useState(false);

  // Modal states
  const [isAddPageOpen, setIsAddPageOpen] = useState(false);
  const [isEditQuestionOpen, setIsEditQuestionOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // New page form
  const [newPageTitle, setNewPageTitle] = useState('');

  // Fetch clientId from session on mount
  useEffect(() => {
    fetchSession();
  }, []);

  // Fetch form config when clientId is available
  useEffect(() => {
    if (clientId) {
      fetchFormConfig();
      fetchIntakeSms();
    }
  }, [clientId]);

  const fetchSession = async () => {
    try {
      const response = await fetch('/api/practice/verify-session', {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        if (data.valid && data.practice?.clientId) {
          setClientId(data.practice.clientId);
          setClientName(data.practice.practiceName || data.practice.displayName || 'Your Practice');
        } else {
          toast.error('Session not found');
          router.push('/auth/signin');
        }
      } else {
        router.push('/auth/signin');
      }
    } catch (error) {
      console.error('Error fetching session:', error);
      router.push('/auth/signin');
    }
  };

  const fetchFormConfig = async () => {
    if (!clientId) return;

    try {
      setIsLoading(true);

      const configRes = await fetch(`/api/intake/config/${clientId}`, {
        credentials: 'include'
      });

      if (configRes.ok) {
        const configData = await configRes.json();
        if (configData.config) {
          setConfig(configData.config);
          if (configData.config.pages?.length > 0) {
            setSelectedPageId(configData.config.pages[0].id);
          }
        } else {
          initializeEmptyConfig();
        }
      } else {
        initializeEmptyConfig();
      }
    } catch (error) {
      console.error('Error fetching config:', error);
      toast.error('Failed to load form configuration');
      initializeEmptyConfig();
    } finally {
      setIsLoading(false);
    }
  };

  // Load current Intake SMS setting for this practice
  const fetchIntakeSms = async () => {
    try {
      const res = await fetch('/api/practice/intake-sms', {
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        setIntakeSmsEnabled(data.intakeSmsEnabled !== false);
      }
    } catch (error) {
      console.error('Error fetching intake SMS setting:', error);
    }
  };

  // Toggle Intake SMS for this practice
  const handleToggleSms = async (enabled: boolean) => {
    const previous = intakeSmsEnabled;
    setIntakeSmsEnabled(enabled); // optimistic update
    try {
      setIsSmsSaving(true);
      const res = await fetch('/api/practice/intake-sms', {
        method: 'PUT',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ intakeSmsEnabled: enabled })
      });

      if (res.ok) {
        toast.success(`Intake SMS ${enabled ? 'enabled' : 'disabled'}`);
      } else {
        setIntakeSmsEnabled(previous); // revert
        const error = await res.json().catch(() => ({}));
        toast.error(error.error || 'Failed to update SMS setting');
      }
    } catch (error) {
      setIntakeSmsEnabled(previous); // revert
      console.error('Error updating intake SMS setting:', error);
      toast.error('Failed to update SMS setting');
    } finally {
      setIsSmsSaving(false);
    }
  };

  const initializeEmptyConfig = () => {
    if (!clientId) return;
    const newConfig: IntakeFormConfig = {
      clientId,
      formName: 'Patient Intake Form',
      isActive: true,
      defaultLanguage: 'en',
      supportedLanguages: ['en'],
      pages: []
    };
    setConfig(newConfig);
  };

  // Save configuration
  const handleSave = async () => {
    if (!config || !clientId) return;

    try {
      setIsSaving(true);

      const res = await fetch(`/api/intake/config/${clientId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(config)
      });

      if (res.ok) {
        toast.success('Form configuration saved successfully');
      } else {
        const error = await res.json();
        toast.error(error.message || 'Failed to save configuration');
      }
    } catch (error) {
      console.error('Error saving config:', error);
      toast.error('Failed to save configuration');
    } finally {
      setIsSaving(false);
    }
  };

  // Copy default form
  const handleCopyDefault = async () => {
    if (!clientId) return;

    try {
      setIsLoading(true);
      const res = await fetch(`/api/intake/config/${clientId}/copy-default`, {
        method: 'POST',
        credentials: 'include'
      });

      if (res.ok) {
        const data = await res.json();
        setConfig(data.config);
        if (data.config.pages?.length > 0) {
          setSelectedPageId(data.config.pages[0].id);
        }
        toast.success('Default form copied successfully');
      } else {
        toast.error('Failed to copy default form');
      }
    } catch (error) {
      console.error('Error copying default:', error);
      toast.error('Failed to copy default form');
    } finally {
      setIsLoading(false);
    }
  };

  // Add page
  const handleAddPage = () => {
    if (!config || !newPageTitle.trim()) return;

    const newPage: FormPage = {
      id: generateId(),
      order: config.pages.length + 1,
      title: { [config.defaultLanguage]: newPageTitle },
      description: {},
      questions: []
    };

    setConfig({
      ...config,
      pages: [...config.pages, newPage]
    });
    setSelectedPageId(newPage.id);
    setNewPageTitle('');
    setIsAddPageOpen(false);
    toast.success('Page added. Click "Save Changes" to persist.');
  };

  // Delete page
  const handleDeletePage = (pageId: string) => {
    if (!config) return;

    const updatedPages = config.pages
      .filter(p => p.id !== pageId)
      .map((p, idx) => ({ ...p, order: idx + 1 }));

    setConfig({ ...config, pages: updatedPages });

    if (selectedPageId === pageId) {
      setSelectedPageId(updatedPages[0]?.id || null);
    }
    toast.success('Page deleted. Click "Save Changes" to persist.');
  };

  // Move page up/down
  const handleMovePage = (pageId: string, direction: 'up' | 'down') => {
    if (!config) return;

    const pageIndex = config.pages.findIndex(p => p.id === pageId);
    if (pageIndex === -1) return;

    const newIndex = direction === 'up' ? pageIndex - 1 : pageIndex + 1;
    if (newIndex < 0 || newIndex >= config.pages.length) return;

    const newPages = [...config.pages];
    [newPages[pageIndex], newPages[newIndex]] = [newPages[newIndex], newPages[pageIndex]];
    newPages.forEach((p, idx) => p.order = idx + 1);

    setConfig({ ...config, pages: newPages });
  };

  // Get selected page
  const selectedPage = config?.pages.find(p => p.id === selectedPageId);

  // Add question to page
  const handleAddQuestion = () => {
    if (!selectedPage || !config) return;

    const newQuestion: Question = {
      id: generateId(),
      type: 'text',
      order: selectedPage.questions.length + 1,
      required: false,
      label: { [config.defaultLanguage]: 'New Question' }
    };

    setEditingQuestion(newQuestion);
    setEditingPageId(selectedPageId);
    setIsEditQuestionOpen(true);
  };

  // Save question
  const handleSaveQuestion = (question: Question) => {
    if (!config || !editingPageId) return;

    const updatedPages = config.pages.map(page => {
      if (page.id !== editingPageId) return page;

      const existingIndex = page.questions.findIndex(q => q.id === question.id);
      if (existingIndex >= 0) {
        const updatedQuestions = [...page.questions];
        updatedQuestions[existingIndex] = question;
        return { ...page, questions: updatedQuestions };
      } else {
        return { ...page, questions: [...page.questions, question] };
      }
    });

    setConfig({ ...config, pages: updatedPages });
    setIsEditQuestionOpen(false);
    setEditingQuestion(null);
    setEditingPageId(null);
    toast.success('Question saved. Click "Save Changes" to persist.');
  };

  // Delete question
  const handleDeleteQuestion = (pageId: string, questionId: string) => {
    if (!config) return;

    const updatedPages = config.pages.map(page => {
      if (page.id !== pageId) return page;

      const updatedQuestions = page.questions
        .filter(q => q.id !== questionId)
        .map((q, idx) => ({ ...q, order: idx + 1 }));

      return { ...page, questions: updatedQuestions };
    });

    setConfig({ ...config, pages: updatedPages });
    toast.success('Question deleted. Click "Save Changes" to persist.');
  };

  // Move question
  const handleMoveQuestion = (pageId: string, questionId: string, direction: 'up' | 'down') => {
    if (!config) return;

    const updatedPages = config.pages.map(page => {
      if (page.id !== pageId) return page;

      const qIndex = page.questions.findIndex(q => q.id === questionId);
      if (qIndex === -1) return page;

      const newIndex = direction === 'up' ? qIndex - 1 : qIndex + 1;
      if (newIndex < 0 || newIndex >= page.questions.length) return page;

      const newQuestions = [...page.questions];
      [newQuestions[qIndex], newQuestions[newIndex]] = [newQuestions[newIndex], newQuestions[qIndex]];
      newQuestions.forEach((q, idx) => q.order = idx + 1);

      return { ...page, questions: newQuestions };
    });

    setConfig({ ...config, pages: updatedPages });
  };

  // Edit question
  const handleEditQuestion = (pageId: string, question: Question) => {
    setEditingQuestion({ ...question });
    setEditingPageId(pageId);
    setIsEditQuestionOpen(true);
  };

  // Update page title
  const handleUpdatePageTitle = (pageId: string, langCode: string, value: string) => {
    if (!config) return;

    const updatedPages = config.pages.map(page => {
      if (page.id !== pageId) return page;
      return {
        ...page,
        title: { ...page.title, [langCode]: value }
      };
    });

    setConfig({ ...config, pages: updatedPages });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex">
        <Sidebar userRole="medical" />
        <div className="flex-1 flex flex-col">
          <Header />
          <main className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <BrandLoader label="Loading form builder" />
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (!clientId) {
    return (
      <div className="min-h-screen bg-gray-50 flex">
        <Sidebar userRole="medical" />
        <div className="flex-1 flex flex-col">
          <Header />
          <main className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <ClipboardList className="h-12 w-12 mx-auto text-gray-300 mb-4" />
              <p className="text-gray-500">Unable to load client information</p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="medical" />

      <div className="flex-1 flex flex-col">
        <Header />

        <main className="flex-1 p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <ClipboardList className="h-7 w-7 text-[#2B8C82]" />
                Intake Form Builder
              </h1>
              <p className="text-gray-600">{clientName}</p>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setIsPreviewOpen(true)}>
                <Eye className="h-4 w-4 mr-2" />
                Preview
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving ? (
                  <Loader className="h-4 w-4 mr-2" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Save Changes
              </Button>
            </div>
          </div>

          {/* Intake SMS Setting */}
          <Card className="mb-6">
            <CardContent className="py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50">
                    <MessageSquare className="h-5 w-5 text-blue-500" />
                  </div>
                  <div>
                    <Label htmlFor="intake-sms-toggle" className="text-sm font-medium text-gray-900">
                      Intake SMS
                    </Label>
                    <p className="text-sm text-gray-500">
                      Send patients a text message with a link to complete their intake form.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="intake-sms-toggle"
                    checked={intakeSmsEnabled}
                    onCheckedChange={handleToggleSms}
                    disabled={isSmsSaving}
                  />
                  <span className={`text-xs ${intakeSmsEnabled ? 'text-green-600' : 'text-gray-400'}`}>
                    {intakeSmsEnabled ? 'On' : 'Off'}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Empty State - No Pages */}
          {config && config.pages.length === 0 && (
            <Card className="mb-6">
              <CardContent className="py-12">
                <div className="text-center">
                  <FileText className="h-12 w-12 mx-auto text-gray-300 mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    No Form Pages Yet
                  </h3>
                  <p className="text-gray-500 mb-6 max-w-md mx-auto">
                    Start building your intake form by adding pages, or copy the default form template to get started quickly.
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    <Button onClick={handleCopyDefault} variant="outline">
                      <Copy className="h-4 w-4 mr-2" />
                      Copy Default Form
                    </Button>
                    <Button onClick={() => setIsAddPageOpen(true)}>
                      <Plus className="h-4 w-4 mr-2" />
                      Add First Page
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Main Builder Area */}
          {config && config.pages.length > 0 && (
            <div className="grid grid-cols-12 gap-6">
              {/* Left Sidebar - Pages */}
              <div className="col-span-3 space-y-4">
                {/* Pages Card */}
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-medium">Pages</CardTitle>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsAddPageOpen(true)}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="space-y-2">
                      {config.pages.map((page, idx) => (
                        <div
                          key={page.id}
                          className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                            selectedPageId === page.id
                              ? 'border-[#2B8C82] bg-[#2B8C82]/5'
                              : 'border-gray-200 hover:border-gray-300'
                          }`}
                          onClick={() => setSelectedPageId(page.id)}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <GripVertical className="h-4 w-4 text-gray-400" />
                              <span className="text-sm font-medium">
                                {page.title[config.defaultLanguage] || page.title['en'] || `Page ${idx + 1}`}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                className="p-1 hover:bg-gray-100 rounded"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMovePage(page.id, 'up');
                                }}
                                disabled={idx === 0}
                              >
                                <ChevronUp className="h-3 w-3" />
                              </button>
                              <button
                                className="p-1 hover:bg-gray-100 rounded"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMovePage(page.id, 'down');
                                }}
                                disabled={idx === config.pages.length - 1}
                              >
                                <ChevronDown className="h-3 w-3" />
                              </button>
                              <button
                                className="p-1 hover:bg-red-100 hover:text-red-600 rounded"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeletePage(page.id);
                                }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mt-1 ml-6">
                            {page.questions.length} question{page.questions.length !== 1 ? 's' : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Main Content - Page Editor */}
              <div className="col-span-9">
                {selectedPage ? (
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div className="flex-1 mr-4">
                          <Label className="text-xs text-gray-500 mb-1 block">
                            Page Title
                          </Label>
                          <Input
                            value={selectedPage.title[config.defaultLanguage] || selectedPage.title['en'] || ''}
                            onChange={(e) => handleUpdatePageTitle(selectedPage.id, config.defaultLanguage, e.target.value)}
                            placeholder="Enter page title..."
                            className="text-lg font-semibold"
                          />
                        </div>
                        <Button onClick={handleAddQuestion}>
                          <Plus className="h-4 w-4 mr-2" />
                          Add Question
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {selectedPage.questions.length === 0 ? (
                        <div className="text-center py-12 border-2 border-dashed border-gray-200 rounded-lg">
                          <FileText className="h-8 w-8 mx-auto text-gray-300 mb-2" />
                          <p className="text-gray-500">No questions yet</p>
                          <Button
                            variant="link"
                            onClick={handleAddQuestion}
                            className="mt-2"
                          >
                            Add your first question
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {selectedPage.questions.map((question, idx) => (
                            <div
                              key={question.id}
                              className="p-4 border rounded-lg hover:border-gray-300 transition-colors"
                            >
                              <div className="flex items-start justify-between">
                                <div className="flex items-start gap-3">
                                  <GripVertical className="h-5 w-5 text-gray-400 mt-0.5 cursor-grab" />
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-medium">
                                        {question.label[config.defaultLanguage] || question.label['en'] || 'Untitled Question'}
                                      </span>
                                      {question.required && (
                                        <Badge variant="secondary" className="text-xs">Required</Badge>
                                      )}
                                    </div>
                                    <p className="text-sm text-gray-500 mt-1">
                                      Type: {QUESTION_TYPES.find(t => t.value === question.type)?.label || question.type}
                                      {question.options && ` • ${question.options.length} options`}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    className="p-1.5 hover:bg-gray-100 rounded"
                                    onClick={() => handleMoveQuestion(selectedPage.id, question.id, 'up')}
                                    disabled={idx === 0}
                                  >
                                    <ChevronUp className="h-4 w-4" />
                                  </button>
                                  <button
                                    className="p-1.5 hover:bg-gray-100 rounded"
                                    onClick={() => handleMoveQuestion(selectedPage.id, question.id, 'down')}
                                    disabled={idx === selectedPage.questions.length - 1}
                                  >
                                    <ChevronDown className="h-4 w-4" />
                                  </button>
                                  <button
                                    className="p-1.5 hover:bg-gray-100 rounded"
                                    onClick={() => handleEditQuestion(selectedPage.id, question)}
                                  >
                                    <Edit className="h-4 w-4" />
                                  </button>
                                  <button
                                    className="p-1.5 hover:bg-red-100 hover:text-red-600 rounded"
                                    onClick={() => handleDeleteQuestion(selectedPage.id, question.id)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ) : (
                  <Card>
                    <CardContent className="py-12">
                      <div className="text-center text-gray-500">
                        Select a page from the sidebar to edit
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          )}

          {/* Add Page Modal */}
          <Dialog open={isAddPageOpen} onOpenChange={setIsAddPageOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Page</DialogTitle>
                <DialogDescription>
                  Enter a title for the new page
                </DialogDescription>
              </DialogHeader>
              <div className="py-4">
                <Label>Page Title</Label>
                <Input
                  value={newPageTitle}
                  onChange={(e) => setNewPageTitle(e.target.value)}
                  placeholder="e.g., Personal Information"
                  className="mt-2"
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsAddPageOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleAddPage} disabled={!newPageTitle.trim()}>
                  Add Page
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Edit Question Modal */}
          <Dialog open={isEditQuestionOpen} onOpenChange={setIsEditQuestionOpen}>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>
                  {editingQuestion?.label[config?.defaultLanguage || 'en'] ? 'Edit Question' : 'Add Question'}
                </DialogTitle>
              </DialogHeader>
              {editingQuestion && config && (
                <div className="space-y-4 py-4 max-h-[60vh] overflow-y-auto">
                  {/* Question Type */}
                  <div>
                    <Label>Question Type</Label>
                    <Select
                      value={editingQuestion.type}
                      onValueChange={(value: any) => setEditingQuestion({ ...editingQuestion, type: value })}
                    >
                      <SelectTrigger className="mt-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {QUESTION_TYPES.map(type => (
                          <SelectItem key={type.value} value={type.value}>
                            {type.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Required Toggle */}
                  <div className="flex items-center justify-between">
                    <Label>Required</Label>
                    <Switch
                      checked={editingQuestion.required}
                      onCheckedChange={(checked) => setEditingQuestion({ ...editingQuestion, required: checked })}
                    />
                  </div>

                  {/* Question Label */}
                  <div>
                    <Label>Question Label</Label>
                    <Input
                      value={editingQuestion.label['en'] || ''}
                      onChange={(e) => setEditingQuestion({
                        ...editingQuestion,
                        label: { en: e.target.value }
                      })}
                      placeholder="Enter question text..."
                      className="mt-2"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      The form will be auto-translated for patients in their selected language.
                    </p>
                  </div>

                  {/* Options for radio/checkbox */}
                  {(editingQuestion.type === 'radio' || editingQuestion.type === 'checkbox') && (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <Label>Options</Label>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const newOption: QuestionOption = {
                              id: generateId(),
                              value: `option_${(editingQuestion.options?.length || 0) + 1}`,
                              label: { [config.defaultLanguage]: `Option ${(editingQuestion.options?.length || 0) + 1}` }
                            };
                            setEditingQuestion({
                              ...editingQuestion,
                              options: [...(editingQuestion.options || []), newOption]
                            });
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Add Option
                        </Button>
                      </div>
                      <div className="space-y-2">
                        {(editingQuestion.options || []).map((option, idx) => (
                          <div key={option.id} className="flex items-center gap-2 p-2 border rounded">
                            <Input
                              value={option.label['en'] || ''}
                              onChange={(e) => {
                                const updatedOptions = editingQuestion.options?.map(o =>
                                  o.id === option.id
                                    ? { ...o, label: { en: e.target.value }, value: e.target.value }
                                    : o
                                );
                                setEditingQuestion({ ...editingQuestion, options: updatedOptions });
                              }}
                              placeholder="Option label"
                              className="flex-1"
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                const updatedOptions = editingQuestion.options?.filter(o => o.id !== option.id);
                                setEditingQuestion({ ...editingQuestion, options: updatedOptions });
                              }}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Scale options */}
                  {editingQuestion.type === 'scale' && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Min Value</Label>
                        <Input
                          type="number"
                          value={editingQuestion.min || 1}
                          onChange={(e) => setEditingQuestion({ ...editingQuestion, min: parseInt(e.target.value) })}
                          className="mt-2"
                        />
                      </div>
                      <div>
                        <Label>Max Value</Label>
                        <Input
                          type="number"
                          value={editingQuestion.max || 10}
                          onChange={(e) => setEditingQuestion({ ...editingQuestion, max: parseInt(e.target.value) })}
                          className="mt-2"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsEditQuestionOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => editingQuestion && handleSaveQuestion(editingQuestion)}>
                  Save Question
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Preview Modal */}
          <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Form Preview</DialogTitle>
                <DialogDescription>
                  This is how the form will appear to patients
                </DialogDescription>
              </DialogHeader>
              <div className="py-4">
                <p className="text-sm text-gray-500 mb-4">
                  Note: Patients can select their preferred language and the form will be auto-translated.
                </p>

                {/* Preview pages */}
                {config?.pages.map((page, pageIdx) => (
                  <div key={page.id} className="mb-6 p-4 border rounded-lg">
                    <h3 className="text-lg font-semibold mb-4">
                      Page {pageIdx + 1}: {page.title[config.defaultLanguage] || page.title['en']}
                    </h3>
                    <div className="space-y-4">
                      {page.questions.map(question => (
                        <div key={question.id} className="space-y-2">
                          <Label>
                            {question.label[config.defaultLanguage] || question.label['en']}
                            {question.required && <span className="text-red-500 ml-1">*</span>}
                          </Label>
                          {question.type === 'text' && (
                            <Input disabled placeholder="Text input..." />
                          )}
                          {question.type === 'textarea' && (
                            <Textarea disabled placeholder="Long text input..." />
                          )}
                          {question.type === 'date' && (
                            <Input type="date" disabled />
                          )}
                          {question.type === 'number' && (
                            <Input type="number" disabled placeholder="Number..." />
                          )}
                          {question.type === 'radio' && (
                            <div className="space-y-2">
                              {question.options?.map(option => (
                                <div key={option.id} className="flex items-center gap-2">
                                  <input type="radio" disabled />
                                  <span>{option.label[config.defaultLanguage] || option.label['en']}</span>
                                </div>
                              ))}
                            </div>
                          )}
                          {question.type === 'checkbox' && (
                            <div className="space-y-2">
                              {question.options?.map(option => (
                                <div key={option.id} className="flex items-center gap-2">
                                  <input type="checkbox" disabled />
                                  <span>{option.label[config.defaultLanguage] || option.label['en']}</span>
                                </div>
                              ))}
                            </div>
                          )}
                          {question.type === 'scale' && (
                            <div className="flex items-center gap-2">
                              <span>{question.min || 1}</span>
                              <input type="range" min={question.min || 1} max={question.max || 10} disabled className="flex-1" />
                              <span>{question.max || 10}</span>
                            </div>
                          )}
                          {question.type === 'body_selector' && (
                            <div className="p-4 bg-gray-100 rounded text-center text-gray-500">
                              Body Pain Selector Component
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </DialogContent>
          </Dialog>
        </main>
      </div>
    </div>
  );
}
