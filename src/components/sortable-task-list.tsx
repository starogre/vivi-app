'use client';

import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Task } from '@/lib/db';
import { TaskItem } from './task-item';
import { GripVertical } from 'lucide-react';

interface SortableTaskListProps {
  tasks: Task[];
  onTaskClick: (task: Task) => void;
  onToggleComplete: (task: Task, checked: boolean) => void;
  onMoveToFocus: (task: Task) => void;
  onRemoveFromFocus: (task: Task) => void;
  onEditPomodoros?: (task: Task) => void;
  onImageAdd: (task: Task, files: File[]) => void;
  onImageClick: (task: Task) => void;
  onReorder: (tasks: Task[]) => void;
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
  } = useSortable({ id: task.id! });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? undefined : (transition || 'transform 200ms ease'), // Smooth transition when not dragging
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
      <div className="pl-7"> {/* Add padding to align content with drag handle area */}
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

export function SortableTaskList({
  tasks,
  onTaskClick,
  onToggleComplete,
  onMoveToFocus,
  onRemoveFromFocus,
  onEditPomodoros,
  onImageAdd,
  onImageClick,
  onReorder,
  lightboxOpen,
  selectedTaskId,
}: SortableTaskListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = tasks.findIndex((t) => t.id === active.id);
      const newIndex = tasks.findIndex((t) => t.id === over.id);

      const reorderedTasks = arrayMove(tasks, oldIndex, newIndex);
      
      // Update order values
      const updatedTasks = reorderedTasks.map((task, index) => ({
        ...task,
        order: index,
      }));

      // Call reorder immediately - the optimistic update in handleReorder will prevent refetch during animation
      onReorder(updatedTasks);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={tasks.map((t) => t.id!).filter(Boolean)} strategy={verticalListSortingStrategy}>
        <div className="space-y-1.5">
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
    </DndContext>
  );
}

