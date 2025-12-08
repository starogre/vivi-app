'use client';

import { useState, useEffect } from 'react';
import { Task, TaskImage, db } from '@/lib/db';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { ImageLightbox } from '@/components/image-lightbox';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Trash2, ArrowRight, CheckCircle2, Circle, CalendarIcon, X, Image as ImageIcon, Upload, RotateCcw, Edit2, Plus } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useDropzone } from 'react-dropzone';
import { compressImage, getImageDataUrl } from '@/lib/imageUtils';
import { extractAndSaveLinks } from '@/lib/db';
import { normalizeUrl, shortenUrl, getLinkTypeLabel } from '@/lib/linkUtils';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useQuery } from '@tanstack/react-query';

interface TaskDetailSheetProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TaskDetailSheet({ task, open, onOpenChange }: TaskDetailSheetProps) {
  const queryClient = useQueryClient();
  const [description, setDescription] = useState(task?.description || '');
  const [taskTitle, setTaskTitle] = useState(task?.title || '');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [newLink, setNewLink] = useState('');
  const [localLinks, setLocalLinks] = useState<string[]>([]);
  const [linkTitles, setLinkTitles] = useState<Record<string, string>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [localImages, setLocalImages] = useState<TaskImage[]>(task?.images || []);
  const [deletedImage, setDeletedImage] = useState<{ image: TaskImage; index: number } | null>(null);
  const [category, setCategory] = useState<string>(task?.category || '');
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [isAddingNewCategory, setIsAddingNewCategory] = useState(false);

  // Get all existing categories from tasks
  const { data: allCategories } = useQuery({
    queryKey: ['task-categories'],
    queryFn: async () => {
      const tasks = await db.tasks.toArray();
      const categories = new Set<string>();
      tasks.forEach(t => {
        if (t.category) categories.add(t.category);
      });
      return Array.from(categories).sort();
    },
  });

  useEffect(() => {
    if (task) {
      setDescription(task.description || '');
      setTaskTitle(task.title || '');
      setLocalImages(task.images || []);
      setCategory(task.category || '');
      // Support both old externalLink and new externalLinks
      const links = task.externalLinks || (task.externalLink ? [task.externalLink] : []);
      setLocalLinks(links);
      setIsEditingTitle(false);
      setNewLink('');
      setIsAddingNewCategory(false);
      setNewCategoryInput('');
      
      // Fetch link titles from links table
      if (links.length > 0) {
        db.links.where('url').anyOf(links).toArray().then(linkRecords => {
          const titles: Record<string, string> = {};
          linkRecords.forEach(link => {
            titles[link.url] = link.title;
          });
          setLinkTitles(titles);
        });
      } else {
        setLinkTitles({});
      }
    }
  }, [task]);

  const updateTaskMutation = useMutation({
    mutationFn: async (updates: Partial<Task>) => {
      if (task?.id) {
        await db.tasks.update(task.id, updates);
        // Update local state immediately for real-time UI
        if (updates.images !== undefined) {
          setLocalImages(updates.images);
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['archive-tasks'] });
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: async () => {
      if (task?.id) {
        await db.tasks.update(task.id, { status: 'completed', completedAt: new Date() });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['archive-tasks'] });
      onOpenChange(false);
    },
  });

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif']
    },
    onDrop: async (acceptedFiles) => {
      if (!task?.id || acceptedFiles.length === 0) return;

      try {
        const compressedImages = await Promise.all(
          acceptedFiles.map(file => compressImage(file))
        );

        const currentImages = localImages;
        const updatedImages = [...currentImages, ...compressedImages];
        setLocalImages(updatedImages);
        updateTaskMutation.mutate({ images: updatedImages });
      } catch (error) {
        toast.error('Failed to add images');
        console.error('Error compressing images:', error);
      }
    },
  });

  const toggleComplete = (checked: boolean) => {
    updateTaskMutation.mutate({ 
      status: checked ? 'completed' : 'todo',
      completedAt: checked ? new Date() : undefined
    });
    if (checked) {
      onOpenChange(false);
    }
  };

  const moveToFocus = () => {
    updateTaskMutation.mutate({ isFocus: true });
  };

  const removeFromFocus = () => {
    updateTaskMutation.mutate({ isFocus: false });
  };

  const saveDescription = () => {
    updateTaskMutation.mutate({ description });
  };

  const saveTitle = () => {
    if (taskTitle.trim() && taskTitle !== task?.title) {
      updateTaskMutation.mutate({ title: taskTitle.trim() });
    }
    setIsEditingTitle(false);
  };

  const handleAddLink = async () => {
    if (!newLink.trim() || !task?.id) return;

    // Normalize URL first (adds https:// if missing, etc.)
    const normalizedUrl = normalizeUrl(newLink.trim());
    
    // Validate URL
    try {
      new URL(normalizedUrl);
    } catch {
      toast.error('Please enter a valid URL');
      return;
    }

    // Check if link already exists (normalize all existing links for comparison)
    const normalizedExistingLinks = localLinks.map(link => normalizeUrl(link));
    if (normalizedExistingLinks.includes(normalizedUrl)) {
      toast.error('This link is already added');
      setNewLink('');
      return;
    }

    // Add to local state immediately
    const updatedLinks = [...localLinks, normalizedUrl];
    setLocalLinks(updatedLinks);
    
    // Update task with new links array
    updateTaskMutation.mutate({ externalLinks: updatedLinks });
    
    // Extract and save link to links table (this will fetch the title and avoid duplicates)
    await extractAndSaveLinks(normalizedUrl, task.id);
    
    // Refresh link title from database for immediate display
    const linkRecord = await db.links
      .where('url').equals(normalizedUrl)
      .and(link => link.sourceTaskId === task.id)
      .first();
    if (linkRecord) {
      setLinkTitles(prev => ({ ...prev, [normalizedUrl]: linkRecord.title }));
    }
    
    setNewLink('');
    queryClient.invalidateQueries({ queryKey: ['links'] });
  };

  const handleRemoveLink = (linkToRemove: string) => {
    const updatedLinks = localLinks.filter(link => link !== linkToRemove);
    setLocalLinks(updatedLinks);
    updateTaskMutation.mutate({ externalLinks: updatedLinks });
  };

  const toggleSubTask = (subTaskId: string) => {
    if (!task?.subTasks) return;
    const updated = task.subTasks.map(st => 
      st.id === subTaskId ? { ...st, completed: !st.completed } : st
    );
    updateTaskMutation.mutate({ subTasks: updated });
  };

  const handleDeleteImage = (imageId: string, index: number) => {
    if (!localImages || !task?.id) return;

    const imageToDelete = localImages[index];
    const updatedImages = localImages.filter((_, i) => i !== index);
    setLocalImages(updatedImages);
    setDeletedImage({ image: imageToDelete, index });

    updateTaskMutation.mutate({ images: updatedImages });

    // Auto-hide undo button after 5 seconds
    setTimeout(() => {
      setDeletedImage(null);
    }, 5000);
  };

  const handleUndoDelete = () => {
    if (!deletedImage || !task?.id) return;

    const restored = [...localImages];
    restored.splice(deletedImage.index, 0, deletedImage.image);
    setLocalImages(restored);
    updateTaskMutation.mutate({ images: restored });
    setDeletedImage(null);
  };

  const handleImageClick = (index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  if (!task) return null;

  const getPriorityBadgeColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'bg-red-500 text-white';
      case 'medium': return 'bg-yellow-500 text-white';
      case 'low': return 'bg-blue-500 text-white';
      case 'info': return 'bg-gray-400 text-white';
      default: return 'bg-secondary text-secondary-foreground';
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto p-6">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Checkbox 
                checked={task.status === 'completed'} 
                onCheckedChange={toggleComplete}
              />
              {isEditingTitle ? (
                <div className="flex items-center gap-2 flex-1">
                  <Input
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    onBlur={saveTitle}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        saveTitle();
                      } else if (e.key === 'Escape') {
                        setTaskTitle(task.title || '');
                        setIsEditingTitle(false);
                      }
                    }}
                    className="flex-1 h-8 text-base font-semibold"
                    autoFocus
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2 flex-1 group">
                  <span className={cn(task.status === 'completed' && "line-through", "flex-1")}>{task.title}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => setIsEditingTitle(true)}
                    title="Edit title"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </SheetTitle>
            <SheetDescription className="flex items-center gap-2 flex-wrap mt-2">
              <Badge className={cn("text-xs", getPriorityBadgeColor(task.priority))}>
                {task.priority}
              </Badge>
              {task.isFocus && <Badge className="bg-green-600 text-xs">Focus</Badge>}
              {task.dueDate && (
                <Badge variant="outline" className="text-xs">
                  Due: {format(task.dueDate, 'MMM d, yyyy')}
                </Badge>
              )}
              {task.isStale && <Badge variant="outline" className="text-xs">🕸️ Stale</Badge>}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-4">
            {/* Focus Controls */}
            <div className="flex gap-2">
              {!task.isFocus && task.status !== 'completed' && (
                <Button size="sm" variant="outline" onClick={moveToFocus} className="gap-2">
                  <ArrowRight className="h-4 w-4" />
                  Move to Focus
                </Button>
              )}
              {task.isFocus && task.status !== 'completed' && (
                <Button size="sm" variant="outline" onClick={removeFromFocus} className="gap-2">
                  <ArrowRight className="h-4 w-4 rotate-180" />
                  Remove from Focus
                </Button>
              )}
            </div>

            <Separator />

            {/* Due Date - Compact */}
            <div>
              <h3 className="font-semibold text-sm mb-1.5">Due Date</h3>
              <div className="flex items-center gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className={cn("justify-start text-left font-normal h-8", !task.dueDate && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                      {task.dueDate ? format(task.dueDate, 'MMM d, yyyy') : 'Pick a date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={task.dueDate || undefined}
                      onSelect={(date) => {
                        if (date) {
                          updateTaskMutation.mutate({ dueDate: date });
                          document.body.click();
                        }
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
                {task.dueDate && (
                  <Button 
                    variant="ghost" 
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => updateTaskMutation.mutate({ dueDate: undefined })}
                    title="Clear due date"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>

            <Separator />

            {/* Category - Compact */}
            <div>
              <h3 className="font-semibold text-sm mb-1.5">Category</h3>
              <div className="flex items-center gap-2">
                {isAddingNewCategory ? (
                  <div className="flex items-center gap-2 flex-1">
                    <Input
                      value={newCategoryInput}
                      onChange={(e) => setNewCategoryInput(e.target.value)}
                      placeholder="Category name..."
                      className="flex-1 h-8 text-sm"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newCategoryInput.trim()) {
                          const newCat = newCategoryInput.trim();
                          setCategory(newCat);
                          updateTaskMutation.mutate({ category: newCat });
                          setIsAddingNewCategory(false);
                          setNewCategoryInput('');
                          queryClient.invalidateQueries({ queryKey: ['task-categories'] });
                        } else if (e.key === 'Escape') {
                          setIsAddingNewCategory(false);
                          setNewCategoryInput('');
                        }
                      }}
                      autoFocus
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (newCategoryInput.trim()) {
                          const newCat = newCategoryInput.trim();
                          setCategory(newCat);
                          updateTaskMutation.mutate({ category: newCat });
                          setIsAddingNewCategory(false);
                          setNewCategoryInput('');
                          queryClient.invalidateQueries({ queryKey: ['task-categories'] });
                        }
                      }}
                      className="h-8"
                    >
                      Add
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setIsAddingNewCategory(false);
                        setNewCategoryInput('');
                      }}
                      className="h-8"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <Select
                      value={category || 'none'}
                      onValueChange={(value) => {
                        if (value === 'none') {
                          setCategory('');
                          updateTaskMutation.mutate({ category: undefined });
                        } else if (value === 'new') {
                          setIsAddingNewCategory(true);
                        } else {
                          setCategory(value);
                          updateTaskMutation.mutate({ category: value });
                        }
                        queryClient.invalidateQueries({ queryKey: ['task-categories'] });
                      }}
                    >
                      <SelectTrigger className="h-8 w-full sm:w-[200px]">
                        <SelectValue placeholder="No category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No category</SelectItem>
                        {allCategories && allCategories.length > 0 && (
                          <>
                            {allCategories.map((cat) => (
                              <SelectItem key={cat} value={cat}>
                                {cat}
                              </SelectItem>
                            ))}
                          </>
                        )}
                        <SelectItem value="new">+ Create new category</SelectItem>
                      </SelectContent>
                    </Select>
                    {category && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => {
                          setCategory('');
                          updateTaskMutation.mutate({ category: undefined });
                          queryClient.invalidateQueries({ queryKey: ['task-categories'] });
                        }}
                        title="Remove category"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>

            <Separator />

            {/* External Links - Compact */}
            <div>
              <h3 className="font-semibold text-sm mb-1.5">External Links</h3>
              
              {/* Display existing links */}
              {localLinks.length > 0 && (
                <div className="space-y-2 mb-2">
                  {localLinks.map((link, index) => {
                    // Get link title from links table or fallback to type label
                    const storedTitle = linkTitles[link] || getLinkTypeLabel(link);
                    const shortUrl = shortenUrl(link, 40);
                    
                    return (
                      <div key={index} className="flex items-start gap-2 p-2 rounded-lg border bg-card hover:bg-accent/50 transition-colors">
                        <a 
                          href={link} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="flex-1 min-w-0"
                        >
                          <div className="flex items-center gap-2 text-blue-600 hover:underline">
                            <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium truncate">{storedTitle}</div>
                              <div className="text-xs text-muted-foreground truncate">{shortUrl}</div>
                            </div>
                          </div>
                        </a>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 flex-shrink-0"
                          onClick={() => handleRemoveLink(link)}
                          title="Remove link"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
              
              {/* Add new link input */}
              <div className="flex items-center gap-2">
                <Input
                  value={newLink}
                  onChange={(e) => setNewLink(e.target.value)}
                  placeholder="Paste URL here..."
                  className="flex-1 h-8 text-sm"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleAddLink();
                    }
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleAddLink}
                  disabled={!newLink.trim()}
                  className="h-8 gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </div>
            </div>

            {/* Description - Moved above Images */}
            <div>
              <h3 className="font-semibold text-sm mb-1.5">Description</h3>
              <Textarea 
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={saveDescription}
                placeholder="Add a description..."
                className="min-h-[80px] text-sm"
              />
            </div>

            <Separator />

            {/* Images Section */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="font-semibold text-sm">Images</h3>
                {/* Inline Undo Button */}
                {deletedImage && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleUndoDelete}
                    className="h-7 text-xs gap-1.5"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Undo Delete
                  </Button>
                )}
              </div>
              
              {/* Drop Zone - More Compact */}
              <div
                {...getRootProps()}
                className={cn(
                  "border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors",
                  isDragActive ? "border-blue-500 bg-blue-50/50" : "border-muted-foreground/25 hover:border-muted-foreground/50"
                )}
              >
                <input {...getInputProps()} />
                <Upload className="h-6 w-6 mx-auto mb-1.5 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">
                  {isDragActive ? 'Drop images here' : 'Drag & drop or click to select'}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">PNG, JPG, WEBP, GIF</p>
              </div>

              {/* Image Thumbnails */}
              {localImages && localImages.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
                  {localImages.map((image, index) => (
                    <div
                      key={image.id}
                      className="relative group aspect-square rounded-lg overflow-hidden border bg-muted cursor-pointer"
                      onClick={() => handleImageClick(index)}
                    >
                      <img
                        src={getImageDataUrl(image)}
                        alt={`Task image ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <Button
                        variant="destructive"
                        size="icon"
                        className="absolute top-1.5 right-1.5 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteImage(image.id, index);
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sub-tasks */}
            {task.subTasks && task.subTasks.length > 0 && (
              <div>
                <h3 className="font-semibold text-sm mb-1.5">Sub-tasks</h3>
                <div className="space-y-1.5">
                  {task.subTasks.map((subTask) => (
                    <div key={subTask.id} className="flex items-center gap-2">
                      <button onClick={() => toggleSubTask(subTask.id)}>
                        {subTask.completed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                      </button>
                      <span className={cn("text-sm", subTask.completed && "line-through text-muted-foreground")}>
                        {subTask.title}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Notes */}
            {task.notes && (
              <div>
                <h3 className="font-semibold text-sm mb-1.5">Notes</h3>
                <p className="text-sm text-muted-foreground">{task.notes}</p>
              </div>
            )}

            {/* Metadata - Compact */}
            <div className="text-xs text-muted-foreground space-y-0.5">
              <p>Created: {format(task.createdAt, 'MMM d, yyyy h:mm a')}</p>
              {task.completedAt && (
                <p>Completed: {format(task.completedAt, 'MMM d, yyyy h:mm a')}</p>
              )}
            </div>

            <Separator />

            {/* Delete Button */}
            <Button 
              variant="destructive" 
              size="sm" 
              onClick={() => deleteTaskMutation.mutate()}
              className="w-full gap-2"
            >
              <Trash2 className="h-4 w-4" />
              Delete Task
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Lightbox */}
      {localImages && localImages.length > 0 && (
        <ImageLightbox
          images={localImages}
          initialIndex={lightboxIndex}
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </>
  );
}
