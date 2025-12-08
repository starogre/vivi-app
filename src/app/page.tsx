'use client';

import { CommandLine } from '@/components/command-line';
import { SidebarAgent } from '@/components/sidebar-agent';
import { TaskItem } from '@/components/task-item';
import { SortableTaskList } from '@/components/sortable-task-list';
import { CategoryTaskList } from '@/components/category-task-list';
import { TaskDetailSheet } from '@/components/task-detail-sheet';
import { DigitalJanitor } from '@/components/digital-janitor';
import { DailyStartupWidget } from '@/components/daily-startup-widget';
import { ImageLightbox } from '@/components/image-lightbox';
import { PomodoroTimer } from '@/components/pomodoro-timer';
import { PomodoroEditDialog } from '@/components/pomodoro-edit-dialog';
import { db, Task } from '@/lib/db';
import { checkTaskHealth } from '@/lib/taskHealth';
import { compressImage } from '@/lib/imageUtils';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Archive, CalendarDays, Sparkles, FileText, Menu, ArrowUpDown } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';

export default function Home() {
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [janitorOpen, setJanitorOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [pomodoroDialogOpen, setPomodoroDialogOpen] = useState(false);
  const [pomodoroTask, setPomodoroTask] = useState<Task | null>(null);
  const queryClient = useQueryClient();

  const { data: tasks, isLoading } = useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      await checkTaskHealth(); // Auto-check task health on load
      return db.tasks.toArray();
    },
    structuralSharing: false, // Disable structural sharing to avoid JSON serialization issues with Date objects
  });

  const updateTaskMutation = useMutation({
    mutationFn: async ({ taskId, updates }: { taskId: number; updates: Partial<Task> }) => {
      await db.tasks.update(taskId, updates);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['archive-tasks'] });
      // Invalidate categories if category was updated
      if (variables.updates.category !== undefined) {
        queryClient.invalidateQueries({ queryKey: ['task-categories'] });
      }
    },
  });

  const sortTasks = (tasks: Task[], useCustomOrder: boolean = true) => {
    const priorityValue = { high: 3, medium: 2, low: 1, info: 0 };
    return [...tasks].sort((a, b) => {
      // If custom order exists and we want to use it, respect it
      if (useCustomOrder && a.order !== undefined && b.order !== undefined) {
        return a.order - b.order;
      }
      // Otherwise, sort by priority then due date
      // 1. Priority
      if (priorityValue[a.priority] !== priorityValue[b.priority]) {
        return priorityValue[b.priority] - priorityValue[a.priority];
      }
      // 2. Due Date (Earliest first, null last)
      if (a.dueDate && b.dueDate) {
        return a.dueDate.getTime() - b.dueDate.getTime();
      }
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return 0;
    });
  };

  const handleReorder = async (reorderedTasks: Task[]) => {
    // Get current tasks to maintain the full list structure
    const currentTasks = queryClient.getQueryData<Task[]>(['tasks']) || [];
    
    // Create a map of reordered tasks by their new order
    const reorderedMap = new Map(reorderedTasks.map(t => [t.id, t]));
    
    // Update the cache optimistically - maintain the full list but update order values
    queryClient.setQueryData(['tasks'], (oldTasks: Task[] | undefined) => {
      if (!oldTasks) return reorderedTasks;
      
      // Update order values for tasks that were reordered, keep others as-is
      return oldTasks.map(task => {
        const reordered = reorderedMap.get(task.id);
        return reordered ? { ...task, order: reordered.order } : task;
      });
    });

    // Update all tasks with their new order values in the database (after a short delay for animation)
    const updates = reorderedTasks.map((task) => ({
      taskId: task.id!,
      updates: { order: task.order },
    }));

    // Update database after animation starts (200ms should be enough for the animation to begin)
    setTimeout(async () => {
      await Promise.all(
        updates.map(({ taskId, updates }) => db.tasks.update(taskId, updates))
      );
    }, 200);
  };

  const handleSortByPriority = async (tasksToSort: Task[]) => {
    const priorityValue = { high: 3, medium: 2, low: 1, info: 0 };
    const sorted = [...tasksToSort].sort((a, b) => {
      // Sort by priority
      if (priorityValue[a.priority] !== priorityValue[b.priority]) {
        return priorityValue[b.priority] - priorityValue[a.priority];
      }
      // Then by due date
      if (a.dueDate && b.dueDate) {
        return a.dueDate.getTime() - b.dueDate.getTime();
      }
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return 0;
    });

    // Update order values based on sorted position
    const updatedTasks = sorted.map((task, index) => ({
      ...task,
      order: index,
    }));

    await handleReorder(updatedTasks);
    toast.success('Tasks sorted by priority');
  };

  const handleMoveToCategory = async (taskId: number, newCategory: string | undefined) => {
    const task = allTasks.find(t => t.id === taskId);
    if (!task) return;

    // Optimistically update the cache
    queryClient.setQueryData(['tasks'], (oldTasks: Task[] | undefined) => {
      if (!oldTasks) return oldTasks;
      return oldTasks.map(t => 
        t.id === taskId ? { ...t, category: newCategory } : t
      );
    });

    // Update in database
    await db.tasks.update(taskId, { category: newCategory });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['task-categories'] });
  };

  const handleReorderCategories = async (categoryOrder: string[]) => {
    // Store category order in localStorage
    if (typeof window !== 'undefined') {
      const orderToStore = categoryOrder.map(cat => cat === 'uncategorized' ? '__uncategorized__' : cat);
      localStorage.setItem('vivi-category-order', JSON.stringify(orderToStore));
    }
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  const handleTaskClick = (task: Task) => {
    setSelectedTask(task);
    setSheetOpen(true);
  };

  const handleToggleComplete = (task: Task, checked: boolean) => {
    if (task.id) {
      updateTaskMutation.mutate({
        taskId: task.id,
        updates: { 
          status: checked ? 'completed' : 'todo',
          completedAt: checked ? new Date() : undefined
        }
      });
    }
  };

  const handleMoveToFocus = (task: Task) => {
    if (task.id) {
      updateTaskMutation.mutate({
        taskId: task.id,
        updates: { isFocus: true }
      });
    }
  };

  const handleRemoveFromFocus = (task: Task) => {
    if (task.id) {
      updateTaskMutation.mutate({
        taskId: task.id,
        updates: { isFocus: false }
      });
    }
  };

  const handleImageAdd = async (task: Task, files: File[]) => {
    if (!task.id || files.length === 0) return;

    try {
      const compressedImages = await Promise.all(
        files.map(file => compressImage(file))
      );

      const currentImages = task.images || [];
      const updatedImages = [...currentImages, ...compressedImages];

      updateTaskMutation.mutate({
        taskId: task.id,
        updates: { images: updatedImages }
      });
    } catch (error) {
      toast.error('Failed to add images');
      console.error('Error compressing images:', error);
    }
  };

  const handleImageClick = (task: Task) => {
    if (task.images && task.images.length > 0) {
      setSelectedTask(task);
      setLightboxIndex(0);
      setLightboxOpen(true);
    }
  };

  const handleEditPomodoros = (task: Task) => {
    setPomodoroTask(task);
    setPomodoroDialogOpen(true);
  };

  const handleSavePomodoros = async (taskId: number, actualPomodoros: number, estimatedPomodoros: number) => {
    await updateTaskMutation.mutateAsync({
      taskId,
      updates: { actualPomodoros, estimatedPomodoros }
    });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    toast.success('Pomodoros updated');
  };

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const allTasks = tasks || [];
  
  // Focus: Active tasks marked as focus
  const focusTasks = sortTasks(allTasks.filter(t => t.status === 'todo' && t.isFocus), true);
  
  // Inbox: Active tasks NOT marked as focus
  const inboxTasks = sortTasks(allTasks.filter(t => t.status === 'todo' && !t.isFocus), true);
  
  // Group inbox tasks by category
  const groupTasksByCategory = (taskList: Task[]) => {
    const grouped: Record<string, Task[]> = {};
    const uncategorized: Task[] = [];
    
    taskList.forEach(task => {
      if (task.category) {
        if (!grouped[task.category]) {
          grouped[task.category] = [];
        }
        grouped[task.category].push(task);
      } else {
        uncategorized.push(task);
      }
    });
    
    return { grouped, uncategorized };
  };
  
  const { grouped: groupedInboxTasks, uncategorized: uncategorizedTasks } = groupTasksByCategory(inboxTasks);
  const categoryNames = Object.keys(groupedInboxTasks).sort();

  return (
    <>
      <div className="flex h-screen overflow-hidden bg-background text-foreground">
        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Bar / Command Line */}
          <div className="border-b p-3 sm:p-6 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10">
             <div className="flex justify-between items-center mb-3 sm:mb-4 gap-2">
                <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
                  <img src="/BlackMage.gif" alt="Vivi" className="h-6 sm:h-8 pixelated" />
                  <span className="hidden sm:inline">Vivi</span>
                </h1>
                
                {/* Desktop Buttons */}
                <div className="hidden md:flex gap-2">
                  <Button variant="outline" size="sm" className="gap-2" onClick={() => setSidebarOpen(!sidebarOpen)}>
                    <FileText className="h-4 w-4" />
                    Generate
                  </Button>
                  <Link href="/links">
                    <Button variant="outline" size="sm" className="gap-2">
                      <FileText className="h-4 w-4" />
                      Links
                    </Button>
                  </Link>
                  <Link href="/weekly-review">
                    <Button variant="outline" size="sm" className="gap-2">
                      <CalendarDays className="h-4 w-4" />
                      Weekly Review
                    </Button>
                  </Link>
                  <Button variant="outline" size="sm" className="gap-2" onClick={() => setJanitorOpen(true)}>
                    <Sparkles className="h-4 w-4" />
                    Janitor
                  </Button>
                  <Link href="/archive">
                    <Button variant="outline" size="sm" className="gap-2">
                      <Archive className="h-4 w-4" />
                      Archive
                    </Button>
                  </Link>
                </div>

                {/* Mobile Menu */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="md:hidden">
                      <Menu className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={() => setSidebarOpen(!sidebarOpen)}>
                      <FileText className="h-4 w-4 mr-2" />
                      Generate
                    </DropdownMenuItem>
                    <Link href="/links">
                      <DropdownMenuItem>
                        <FileText className="h-4 w-4 mr-2" />
                        Links
                      </DropdownMenuItem>
                    </Link>
                    <Link href="/weekly-review">
                      <DropdownMenuItem>
                        <CalendarDays className="h-4 w-4 mr-2" />
                        Weekly Review
                      </DropdownMenuItem>
                    </Link>
                    <DropdownMenuItem onClick={() => setJanitorOpen(true)}>
                      <Sparkles className="h-4 w-4 mr-2" />
                      Janitor
                    </DropdownMenuItem>
                    <Link href="/archive">
                      <DropdownMenuItem>
                        <Archive className="h-4 w-4 mr-2" />
                        Archive
                      </DropdownMenuItem>
                    </Link>
                  </DropdownMenuContent>
                </DropdownMenu>
             </div>
             <CommandLine />
          </div>

          {/* Scrollable Task Area */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-6">
             <div className="max-w-3xl mx-auto space-y-8">
                
                {/* Daily Startup Widget */}
                <div className="space-y-4">
                  <PomodoroTimer />
                  <DailyStartupWidget />
                </div>
                
                {/* Focus Section */}
                <section>
                   <div className="flex items-center justify-between mb-4 pl-7">
                     <h3 className="text-lg font-semibold">Focus ({focusTasks.length})</h3>
                     {focusTasks.length > 0 && (
                       <Button
                         variant="outline"
                         size="sm"
                         onClick={() => handleSortByPriority(focusTasks)}
                         className="gap-2"
                       >
                         <ArrowUpDown className="h-3.5 w-3.5" />
                         Sort by Priority
                       </Button>
                     )}
                   </div>
                   {focusTasks.length === 0 ? (
                     <p className="text-muted-foreground text-sm italic">Nothing in focus. Move items from Inbox!</p>
                   ) : (
                     <SortableTaskList
                       tasks={focusTasks}
                       onTaskClick={handleTaskClick}
                       onToggleComplete={handleToggleComplete}
                       onMoveToFocus={handleMoveToFocus}
                       onRemoveFromFocus={handleRemoveFromFocus}
                       onEditPomodoros={handleEditPomodoros}
                       onImageAdd={handleImageAdd}
                       onImageClick={handleImageClick}
                       onReorder={handleReorder}
                       lightboxOpen={lightboxOpen}
                       selectedTaskId={selectedTask?.id}
                     />
                   )}
                </section>

                {/* Inbox Section */}
                <section>
                   <div className="flex items-center justify-between mb-4 pl-7">
                     <h3 className="text-lg font-semibold">Inbox ({inboxTasks.length})</h3>
                     {inboxTasks.length > 0 && (
                       <Button
                         variant="outline"
                         size="sm"
                         onClick={() => handleSortByPriority(inboxTasks)}
                         className="gap-2"
                       >
                         <ArrowUpDown className="h-3.5 w-3.5" />
                         Sort by Priority
                       </Button>
                     )}
                   </div>
                   {inboxTasks.length === 0 ? (
                     <p className="text-muted-foreground text-sm italic">Inbox is empty. Great job!</p>
                   ) : (
                     <CategoryTaskList
                       categoryGroups={Object.fromEntries(
                         categoryNames.map(cat => [cat, sortTasks(groupedInboxTasks[cat], true)])
                       )}
                       uncategorized={sortTasks(uncategorizedTasks, true)}
                       onTaskClick={handleTaskClick}
                       onToggleComplete={handleToggleComplete}
                       onMoveToFocus={handleMoveToFocus}
                       onRemoveFromFocus={handleRemoveFromFocus}
                       onEditPomodoros={handleEditPomodoros}
                       onImageAdd={handleImageAdd}
                       onImageClick={handleImageClick}
                       onReorder={handleReorder}
                       onMoveToCategory={handleMoveToCategory}
                       onReorderCategories={handleReorderCategories}
                       lightboxOpen={lightboxOpen}
                       selectedTaskId={selectedTask?.id}
                     />
                   )}
                </section>

             </div>
          </div>
        </div>

        {/* Right Sidebar (Glass Box Agent) - Conditionally Rendered */}
        {sidebarOpen && <SidebarAgent onClose={() => setSidebarOpen(false)} />}
      </div>

      {/* Task Detail Sheet */}
      <TaskDetailSheet 
        task={selectedTask} 
        open={sheetOpen} 
        onOpenChange={setSheetOpen}
      />

      {/* Digital Janitor Dialog */}
      <DigitalJanitor 
        open={janitorOpen} 
        onOpenChange={setJanitorOpen}
      />

      {/* Image Lightbox */}
      {selectedTask?.images && selectedTask.images.length > 0 && (
        <ImageLightbox
          images={selectedTask.images}
          initialIndex={lightboxIndex}
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
        />
      )}
      <PomodoroEditDialog
        open={pomodoroDialogOpen}
        onOpenChange={setPomodoroDialogOpen}
        task={pomodoroTask}
        onSave={handleSavePomodoros}
      />
    </>
  );
}
