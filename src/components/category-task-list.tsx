'use client';

import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  useDroppable,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Task } from '@/lib/db';
import { TaskItem } from './task-item';
import { GripVertical } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

interface CategoryTaskListProps {
  categoryGroups: Record<string, Task[]>;
  uncategorized: Task[];
  onTaskClick: (task: Task) => void;
  onToggleComplete: (task: Task, checked: boolean) => void;
  onMoveToFocus: (task: Task) => void;
  onRemoveFromFocus: (task: Task) => void;
  onEditPomodoros?: (task: Task) => void;
  onImageAdd: (task: Task, files: File[]) => void;
  onImageClick: (task: Task) => void;
  onReorder: (tasks: Task[]) => void;
  onMoveToCategory: (taskId: number, newCategory: string | undefined) => void;
  onReorderCategories: (categoryOrder: string[]) => void;
  lightboxOpen: boolean;
  selectedTaskId?: number;
}

function SortableTaskItem({
  task,
  onTaskClick,
  onToggleComplete,
  onMoveToFocus,
  onRemoveFromFocus,
  onEditPomodoros,
  onImageAdd,
  onImageClick,
  lightboxOpen,
  selectedTaskId,
}: {
  task: Task;
  onTaskClick: (task: Task) => void;
  onToggleComplete: (task: Task, checked: boolean) => void;
  onMoveToFocus: (task: Task) => void;
  onRemoveFromFocus: (task: Task) => void;
  onEditPomodoros?: (task: Task) => void;
  onImageAdd: (task: Task, files: File[]) => void;
  onImageClick: (task: Task) => void;
  lightboxOpen: boolean;
  selectedTaskId?: number;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `task-${task.id}`, disabled: false });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? undefined : (transition || 'transform 200ms ease'),
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="relative group">
      <div
        {...attributes}
        {...listeners}
        className="absolute left-0 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing z-10 w-6 flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="pl-7">
        <TaskItem
          task={task}
          onClick={() => onTaskClick(task)}
          onToggleComplete={(checked) => onToggleComplete(task, checked)}
          onMoveToFocus={() => onMoveToFocus(task)}
          onRemoveFromFocus={() => onRemoveFromFocus(task)}
          onEditPomodoros={onEditPomodoros ? () => onEditPomodoros(task) : undefined}
          onImageAdd={(files) => onImageAdd(task, files)}
          onImageClick={() => onImageClick(task)}
          lightboxOpen={lightboxOpen && selectedTaskId === task.id}
        />
      </div>
    </div>
  );
}

function SortableCategorySection({
  category,
  tasks,
  onTaskClick,
  onToggleComplete,
  onMoveToFocus,
  onRemoveFromFocus,
  onEditPomodoros,
  onImageAdd,
  onImageClick,
  lightboxOpen,
  selectedTaskId,
  isUncategorized = false,
  isOver = false,
}: {
  category: string;
  tasks: Task[];
  onTaskClick: (task: Task) => void;
  onToggleComplete: (task: Task, checked: boolean) => void;
  onMoveToFocus: (task: Task) => void;
  onRemoveFromFocus: (task: Task) => void;
  onEditPomodoros?: (task: Task) => void;
  onImageAdd: (task: Task, files: File[]) => void;
  onImageClick: (task: Task) => void;
  lightboxOpen: boolean;
  selectedTaskId?: number;
  isUncategorized?: boolean;
  isOver?: boolean;
}) {
  const taskIds = tasks.map(t => `task-${t.id}`);
  const droppableId = isUncategorized ? 'category-uncategorized' : `category-${category}`;
  const sortableId = isUncategorized ? 'sortable-uncategorized' : `sortable-${category}`;
  
  const { setNodeRef: setDroppableRef, isOver: isDroppableOver } = useDroppable({
    id: droppableId,
  });

  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ 
    id: sortableId,
    data: {
      type: 'category',
      category: isUncategorized ? 'uncategorized' : category,
    },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? undefined : (transition || 'transform 200ms ease'),
    opacity: isDragging ? 0.5 : 1,
  };

  // Combine refs
  const combinedRef = (node: HTMLDivElement | null) => {
    setDroppableRef(node);
    setSortableRef(node);
  };

  return (
    <div 
      ref={combinedRef}
      style={style}
      className={cn(
        "space-y-2 rounded-lg p-2 transition-colors",
        (isOver || isDroppableOver) && "bg-primary/10 border-2 border-primary/30"
      )}
    >
      <div 
        {...attributes}
        {...listeners}
        className="flex items-center gap-2 pl-7 group cursor-grab active:cursor-grabbing select-none -mx-2 px-2 py-2 rounded hover:bg-accent/50 mb-2"
        style={{ touchAction: 'none', position: 'relative', zIndex: 20 }}
        data-category-drag-handle="true"
      >
        <div className="opacity-0 group-hover:opacity-100 transition-opacity">
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </div>
        <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          {isUncategorized ? 'More' : category} ({tasks.length})
        </h4>
      </div>
      <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
        <div className="space-y-1.5" style={{ position: 'relative', zIndex: 1 }}>
          {tasks.map((task) => (
            <SortableTaskItem
              key={task.id}
              task={task}
              onTaskClick={onTaskClick}
              onToggleComplete={onToggleComplete}
              onMoveToFocus={onMoveToFocus}
              onRemoveFromFocus={onRemoveFromFocus}
              onEditPomodoros={onEditPomodoros}
              onImageAdd={onImageAdd}
              onImageClick={onImageClick}
              lightboxOpen={lightboxOpen}
              selectedTaskId={selectedTaskId}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

export function CategoryTaskList({
  categoryGroups,
  uncategorized,
  onTaskClick,
  onToggleComplete,
  onMoveToFocus,
  onRemoveFromFocus,
  onEditPomodoros,
  onImageAdd,
  onImageClick,
  onReorder,
  onMoveToCategory,
  onReorderCategories,
  lightboxOpen,
  selectedTaskId,
}: CategoryTaskListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5, // Require 5px of movement before activating
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const [activeId, setActiveId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  // Get category order from localStorage or use alphabetical
  const getCategoryOrder = (): string[] => {
    if (typeof window === 'undefined') return Object.keys(categoryGroups).sort();
    const stored = localStorage.getItem('vivi-category-order');
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as string[];
        // Filter to only include existing categories, map __uncategorized__ to 'uncategorized'
        return parsed
          .filter((cat: string) => cat === '__uncategorized__' || categoryGroups[cat])
          .map((cat: string) => cat === '__uncategorized__' ? 'uncategorized' : cat);
      } catch {
        return Object.keys(categoryGroups).sort();
      }
    }
    return Object.keys(categoryGroups).sort();
  };

  const storedOrder = getCategoryOrder();
  // Ensure all categories are included, add missing ones at the end
  const allCategories = new Set([...storedOrder, ...Object.keys(categoryGroups)]);
  const finalCategoryOrder = Array.from(allCategories).sort((a, b) => {
    const aIndex = storedOrder.indexOf(a);
    const bIndex = storedOrder.indexOf(b);
    if (aIndex === -1 && bIndex === -1) return a.localeCompare(b);
    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;
    return aIndex - bIndex;
  });

  // Add uncategorized to order if it has tasks
  const categoryOrderWithUncategorized = uncategorized.length > 0
    ? [...finalCategoryOrder, 'uncategorized']
    : finalCategoryOrder;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragOver = (event: DragOverEvent) => {
    setOverId(event.over?.id as string | null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    setOverId(null);

    if (!over) return;

    const activeIdStr = active.id as string;
    const overIdStr = over.id as string;

    // Check if dragging a category section
    if (activeIdStr.startsWith('sortable-')) {
      const sourceCategory = activeIdStr.replace('sortable-', '');
      
      // Check if dropped on another category section
      if (overIdStr.startsWith('sortable-')) {
        const targetCategory = overIdStr.replace('sortable-', '');
        
        if (sourceCategory !== targetCategory) {
          const sourceIndex = categoryOrderWithUncategorized.indexOf(sourceCategory);
          const targetIndex = categoryOrderWithUncategorized.indexOf(targetCategory);
          
          if (sourceIndex !== -1 && targetIndex !== -1) {
            const reordered = arrayMove(categoryOrderWithUncategorized, sourceIndex, targetIndex);
            onReorderCategories(reordered);
          }
        }
      }
      return;
    }

    // Check if dragging a task
    if (activeIdStr.startsWith('task-')) {
      const taskId = parseInt(activeIdStr.replace('task-', ''));
      
      // Find source category
      let sourceCategory: string | undefined;
      for (const [cat, tasks] of Object.entries(categoryGroups)) {
        if (tasks.some(t => t.id === taskId)) {
          sourceCategory = cat;
          break;
        }
      }
      if (!sourceCategory && uncategorized.some(t => t.id === taskId)) {
        sourceCategory = undefined;
      }
      
      // Check if dropped on another task
      if (overIdStr.startsWith('task-')) {
        const targetTaskId = parseInt(overIdStr.replace('task-', ''));
        
        // Find target category
        let targetCategory: string | undefined;
        for (const [cat, tasks] of Object.entries(categoryGroups)) {
          if (tasks.some(t => t.id === targetTaskId)) {
            targetCategory = cat;
            break;
          }
        }
        if (!targetCategory && uncategorized.some(t => t.id === targetTaskId)) {
          targetCategory = undefined;
        }

        // If moving to different category, update category
        if (sourceCategory !== targetCategory) {
          onMoveToCategory(taskId, targetCategory);
          return;
        }

        // Otherwise, reorder within same category
        const categoryTasks = targetCategory 
          ? categoryGroups[targetCategory] 
          : uncategorized;
        
        const oldIndex = categoryTasks.findIndex((t) => t.id === taskId);
        const newIndex = categoryTasks.findIndex((t) => t.id === targetTaskId);

        if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
          const reorderedTasks = arrayMove(categoryTasks, oldIndex, newIndex);
          const updatedTasks = reorderedTasks.map((task, index) => ({
            ...task,
            order: index,
          }));
          onReorder(updatedTasks);
        }
      }
      // Check if dropped on a category droppable area
      else if (overIdStr.startsWith('category-')) {
        const targetCategoryStr = overIdStr.replace('category-', '');
        const targetCategory = targetCategoryStr === 'uncategorized' ? undefined : targetCategoryStr;
        
        // Only move if category changed
        if (sourceCategory !== targetCategory) {
          onMoveToCategory(taskId, targetCategory);
        }
      }
    }
  };

  // Get all task IDs for the main sortable context
  const allTaskIds: string[] = [];
  Object.values(categoryGroups).forEach(tasks => {
    tasks.forEach(t => allTaskIds.push(`task-${t.id}`));
  });
  uncategorized.forEach(t => allTaskIds.push(`task-${t.id}`));

  // Create sortable items list for categories
  const categorySortableItems = categoryOrderWithUncategorized.map(cat => `sortable-${cat}`);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={(e) => {
        handleDragStart(e);
        // Debug: log what's being dragged
        if (typeof window !== 'undefined' && (window as any).DEBUG) {
          console.log('Drag start:', e.active.id);
        }
      }}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <SortableContext 
        items={categorySortableItems} 
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-6">
          {finalCategoryOrder.map((category) => {
            if (!categoryGroups[category]) return null;
            const droppableId = `category-${category}`;
            const isOverThisCategory = overId === droppableId;
            return (
              <SortableCategorySection
                key={category}
                category={category}
                tasks={categoryGroups[category]}
                onTaskClick={onTaskClick}
                onToggleComplete={onToggleComplete}
                onMoveToFocus={onMoveToFocus}
                onRemoveFromFocus={onRemoveFromFocus}
                onEditPomodoros={onEditPomodoros}
                onImageAdd={onImageAdd}
                onImageClick={onImageClick}
                lightboxOpen={lightboxOpen}
                selectedTaskId={selectedTaskId}
                isOver={isOverThisCategory}
              />
            );
          })}
          
          {uncategorized.length > 0 && (
            <SortableCategorySection
              category="More"
              tasks={uncategorized}
              onTaskClick={onTaskClick}
              onToggleComplete={onToggleComplete}
              onMoveToFocus={onMoveToFocus}
              onRemoveFromFocus={onRemoveFromFocus}
              onEditPomodoros={onEditPomodoros}
              onImageAdd={onImageAdd}
              onImageClick={onImageClick}
              lightboxOpen={lightboxOpen}
              selectedTaskId={selectedTaskId}
              isUncategorized={true}
              isOver={overId === 'category-uncategorized'}
            />
          )}
        </div>
      </SortableContext>
    </DndContext>
  );
}

