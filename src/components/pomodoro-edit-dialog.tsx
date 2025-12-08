'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { Task } from '@/lib/db';

interface PomodoroEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: Task | null;
  onSave: (taskId: number, actualPomodoros: number, estimatedPomodoros: number) => void;
}

export function PomodoroEditDialog({
  open,
  onOpenChange,
  task,
  onSave,
}: PomodoroEditDialogProps) {
  const [actualPomodoros, setActualPomodoros] = useState(0);
  const [estimatedPomodoros, setEstimatedPomodoros] = useState(0);

  useEffect(() => {
    if (task) {
      setActualPomodoros(task.actualPomodoros ?? 0);
      setEstimatedPomodoros(task.estimatedPomodoros ?? 0);
    }
  }, [task, open]);

  const handleSave = () => {
    if (task?.id) {
      onSave(task.id, actualPomodoros, estimatedPomodoros);
      onOpenChange(false);
    }
  };

  const incrementActual = () => {
    setActualPomodoros((prev) => prev + 1);
  };

  const decrementActual = () => {
    setActualPomodoros((prev) => Math.max(0, prev - 1));
  };

  const incrementEstimated = () => {
    setEstimatedPomodoros((prev) => prev + 1);
  };

  const decrementEstimated = () => {
    setEstimatedPomodoros((prev) => Math.max(0, prev - 1));
  };

  if (!task) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Act / Est Pomodoros</DialogTitle>
          <DialogDescription>
            Set the actual and estimated pomodoros for "{task.title}"
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            {/* Actual Pomodoros */}
            <div className="space-y-2">
              <Label htmlFor="actual">Actual</Label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Input
                    id="actual"
                    type="number"
                    min="0"
                    value={actualPomodoros}
                    onChange={(e) => setActualPomodoros(Math.max(0, parseInt(e.target.value) || 0))}
                    className="pr-8"
                  />
                  <div className="absolute right-1 top-1/2 -translate-y-1/2 flex flex-col gap-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={incrementActual}
                    >
                      <ChevronUp className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={decrementActual}
                    >
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Estimated Pomodoros */}
            <div className="space-y-2">
              <Label htmlFor="estimated">Estimated</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="estimated"
                  type="number"
                  min="0"
                  value={estimatedPomodoros}
                  onChange={(e) => setEstimatedPomodoros(Math.max(0, parseInt(e.target.value) || 0))}
                  className="flex-1"
                />
                <div className="flex flex-col gap-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0"
                    onClick={incrementEstimated}
                  >
                    <ChevronUp className="h-3 w-3" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0"
                    onClick={decrementEstimated}
                  >
                    <ChevronDown className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

