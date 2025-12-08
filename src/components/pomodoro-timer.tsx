'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

type TimerMode = 'pomodoro' | 'shortBreak' | 'longBreak';

const TIMER_DURATIONS = {
  pomodoro: 25 * 60, // 25 minutes in seconds
  shortBreak: 5 * 60, // 5 minutes in seconds
  longBreak: 15 * 60, // 15 minutes in seconds
};

export function PomodoroTimer() {
  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [timeLeft, setTimeLeft] = useState(TIMER_DURATIONS.pomodoro);
  const [isRunning, setIsRunning] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isRunning && timeLeft > 0) {
      intervalRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            setIsRunning(false);
            // Play notification sound or show alert
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRunning, timeLeft]);

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleModeChange = (newMode: TimerMode) => {
    if (isRunning) {
      setIsRunning(false);
    }
    setMode(newMode);
    setTimeLeft(TIMER_DURATIONS[newMode]);
  };

  const handleReset = () => {
    setIsRunning(false);
    setTimeLeft(TIMER_DURATIONS[mode]);
  };

  const handleStartPause = () => {
    setIsRunning(!isRunning);
  };

  return (
    <div className="rounded-lg border-2 border-primary/30 bg-primary/5 p-6 space-y-4">
      {/* Mode Buttons */}
      <div className="flex gap-2 justify-center">
        <Button
          variant={mode === 'pomodoro' ? 'default' : 'outline'}
          size="sm"
          onClick={() => handleModeChange('pomodoro')}
          className={cn(
            mode === 'pomodoro' && 'bg-primary text-primary-foreground'
          )}
        >
          Pomodoro
        </Button>
        <Button
          variant={mode === 'shortBreak' ? 'default' : 'outline'}
          size="sm"
          onClick={() => handleModeChange('shortBreak')}
          className={cn(
            mode === 'shortBreak' && 'bg-primary text-primary-foreground'
          )}
        >
          Short Break
        </Button>
        <Button
          variant={mode === 'longBreak' ? 'default' : 'outline'}
          size="sm"
          onClick={() => handleModeChange('longBreak')}
          className={cn(
            mode === 'longBreak' && 'bg-primary text-primary-foreground'
          )}
        >
          Long Break
        </Button>
      </div>

      {/* Timer Display */}
      <div className="text-center">
        <div className="text-6xl font-bold mb-4">{formatTime(timeLeft)}</div>
      </div>

      {/* Control Buttons */}
      <div className="flex gap-2 justify-center">
        <Button
          onClick={handleStartPause}
          size="lg"
          className="min-w-[120px]"
        >
          {isRunning ? (
            <>
              <Pause className="mr-2 h-4 w-4" />
              PAUSE
            </>
          ) : (
            <>
              <Play className="mr-2 h-4 w-4" />
              START
            </>
          )}
        </Button>
        <Button
          variant="outline"
          size="lg"
          onClick={handleReset}
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

