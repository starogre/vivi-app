import Dexie, { Table } from 'dexie';

export type Priority = 'low' | 'medium' | 'high' | 'info';
export type TaskStatus = 'todo' | 'completed' | 'someday';

export interface SubTask {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskImage {
  id: string;
  data: string; // base64 encoded
  mimeType: string;
  createdAt: number;
}

export interface Task {
  id?: number;
  title: string;
  status: TaskStatus;
  priority: Priority;
  dueDate?: Date;
  externalLink?: string; // Deprecated - use externalLinks instead
  externalLinks?: string[]; // Array of URLs
  createdAt: Date;
  completedAt?: Date;
  isFocus: boolean;
  notes?: string;
  isStale?: boolean;
  description?: string;
  images?: TaskImage[];
  subTasks?: SubTask[];
  order?: number; // For manual drag-and-drop ordering
  category?: string; // Optional category/group name
  actualPomodoros?: number; // Actual pomodoros completed
  estimatedPomodoros?: number; // Estimated pomodoros needed
}

export interface Link {
  id?: number;
  url: string;
  title: string;
  domain: string;
  sourceTaskId?: number;
  createdAt: Date;
}

export interface DailyChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

export interface DailyState {
  id?: number;
  date: string; // YYYY-MM-DD format
  bigRock: string;
  checklist: DailyChecklistItem[];
}

export class MySubClassedDexie extends Dexie {
  tasks!: Table<Task>;
  links!: Table<Link>;
  dailyStates!: Table<DailyState>;

  constructor() {
    super('ViviDatabase');
    
    this.version(2).stores({
      tasks: '++id, title, status, priority, dueDate, externalLink, createdAt, completedAt, isFocus, isStale'
    }).upgrade(tx => {
      // Migration: add new fields with defaults
      return tx.table('tasks').toCollection().modify(task => {
        task.isStale = task.isStale ?? false;
        task.description = task.description ?? '';
        task.images = task.images ?? [];
        task.subTasks = task.subTasks ?? [];
      });
    });

    // Version 3: Add links and dailyStates tables
    this.version(3).stores({
      tasks: '++id, title, status, priority, dueDate, externalLink, createdAt, completedAt, isFocus, isStale',
      links: '++id, url, domain, sourceTaskId, createdAt',
      dailyStates: '++id, date'
    });

    // Version 4: Update images to be TaskImage[] array
    this.version(4).stores({
      tasks: '++id, title, status, priority, dueDate, externalLink, createdAt, completedAt, isFocus, isStale',
      links: '++id, url, domain, sourceTaskId, createdAt',
      dailyStates: '++id, date'
    }).upgrade(tx => {
      // Migrate old string[] images to TaskImage[] format
      return tx.table('tasks').toCollection().modify(task => {
        if (task.images && Array.isArray(task.images)) {
          // Check if images are old format (string[]) or new format (TaskImage[])
          if (task.images.length > 0 && typeof task.images[0] === 'string') {
            // Convert old format to new format
            task.images = (task.images as string[]).map((data, index) => ({
              id: `img-${task.id}-${index}-${Date.now()}`,
              data,
              mimeType: 'image/png', // Default, will be detected if possible
              createdAt: Date.now()
            }));
          }
        } else {
          task.images = [];
        }
      });
    });

    // Version 5: Migrate externalLink to externalLinks array
    this.version(5).stores({
      tasks: '++id, title, status, priority, dueDate, externalLink, createdAt, completedAt, isFocus, isStale',
      links: '++id, url, domain, sourceTaskId, createdAt',
      dailyStates: '++id, date'
    }).upgrade(tx => {
      return tx.table('tasks').toCollection().modify(task => {
        // Migrate single externalLink to externalLinks array
        if (task.externalLink && typeof task.externalLink === 'string' && !task.externalLinks) {
          task.externalLinks = [task.externalLink];
        } else if (!task.externalLinks) {
          task.externalLinks = [];
        }
      });
    });

    // Version 6: Add order field for drag-and-drop reordering
    this.version(6).stores({
      tasks: '++id, title, status, priority, dueDate, externalLink, createdAt, completedAt, isFocus, isStale, order',
      links: '++id, url, domain, sourceTaskId, createdAt',
      dailyStates: '++id, date'
    }).upgrade(tx => {
      return tx.table('tasks').toCollection().modify((task, index) => {
        // Initialize order based on current index (maintains current order)
        if (task.order === undefined) {
          task.order = index;
        }
      });
    });

    // Version 7: Add category field for grouping tasks
    this.version(7).stores({
      tasks: '++id, title, status, priority, dueDate, externalLink, createdAt, completedAt, isFocus, isStale, order, category',
      links: '++id, url, domain, sourceTaskId, createdAt',
      dailyStates: '++id, date'
    }).upgrade(tx => {
      return tx.table('tasks').toCollection().modify(task => {
        // Initialize category as undefined (optional field)
        if (task.category === undefined) {
          task.category = undefined;
        }
      });
    });

    // Version 8: Add pomodoro fields
    this.version(8).stores({
      tasks: '++id, title, status, priority, dueDate, externalLink, createdAt, completedAt, isFocus, isStale, order, category',
      links: '++id, url, domain, sourceTaskId, createdAt',
      dailyStates: '++id, date'
    }).upgrade(tx => {
      return tx.table('tasks').toCollection().modify(task => {
        // Initialize pomodoro fields
        if (task.actualPomodoros === undefined) {
          task.actualPomodoros = 0;
        }
        if (task.estimatedPomodoros === undefined) {
          task.estimatedPomodoros = 0;
        }
      });
    });
  }
}

export const db = new MySubClassedDexie();

// Helper to get or create today's daily state
export async function getTodayState(): Promise<DailyState> {
  const today = new Date().toISOString().split('T')[0];
  
  let state = await db.dailyStates.where('date').equals(today).first();
  
  if (!state) {
    const defaultChecklist: DailyChecklistItem[] = [
      { id: 'triage', label: 'Triage Inboxes (Slack/Email)', completed: false },
      { id: 'calendar', label: 'Review Calendar', completed: false }
    ];
    
    const newState: DailyState = {
      date: today,
      bigRock: '',
      checklist: defaultChecklist
    };
    
    const id = await db.dailyStates.add(newState);
    state = { ...newState, id };
  }
  
  return state;
}

// Helper to extract and save links from text
export async function extractAndSaveLinks(text: string, taskId?: number): Promise<void> {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const urls = text.match(urlRegex);
  
  if (!urls || urls.length === 0) return;
  
  // Import fetchPageTitle dynamically to avoid circular dependencies
  const { fetchPageTitle, normalizeUrl } = await import('./linkUtils');
  
  for (const url of urls) {
    try {
      const normalizedUrl = normalizeUrl(url);
      const urlObj = new URL(normalizedUrl);
      const domain = urlObj.hostname.replace('www.', '');
      
      // FIRST: Check if link already exists for this task
      const existingForTask = await db.links
        .where('url').equals(normalizedUrl)
        .and(link => link.sourceTaskId === taskId)
        .first();
      
      // If it already exists for this task, just update title if we get a better one
      if (existingForTask) {
        // Try to fetch actual page title to see if we can improve it
        const fetchedTitle = await fetchPageTitle(normalizedUrl);
        
        // Only update if we got a better title (fetched title is better than generic)
        if (fetchedTitle && fetchedTitle !== existingForTask.title) {
          // Check if current title is generic (domain-based)
          const urlPath = urlObj.pathname.toLowerCase();
          const isGenericTitle = 
            existingForTask.title === domain.charAt(0).toUpperCase() + domain.slice(1) ||
            existingForTask.title === 'Figma File' ||
            existingForTask.title === 'ClickUp Task' ||
            existingForTask.title === 'Google Doc' ||
            existingForTask.title === 'Google Sheet' ||
            existingForTask.title === 'Notion Page' ||
            existingForTask.title === 'GitHub';
          
          // Update if we have a fetched title and current is generic, or if fetched is different
          if (isGenericTitle || fetchedTitle !== existingForTask.title) {
            await db.links.update(existingForTask.id!, { title: fetchedTitle });
          }
        }
        continue; // Skip creating a new entry
      }
      
      // SECOND: Try to fetch actual page title BEFORE creating entry
      let title = await fetchPageTitle(normalizedUrl);
      
      // Fallback to domain-based title if fetch fails
      if (!title) {
        const urlPath = urlObj.pathname.toLowerCase();
        if (domain.includes('figma.com')) title = 'Figma File';
        else if (domain.includes('clickup.com')) title = 'ClickUp Task';
        else if (domain.includes('docs.google.com') && urlPath.includes('/document/')) title = 'Google Doc';
        else if (domain.includes('docs.google.com') && urlPath.includes('/spreadsheets/')) title = 'Google Sheet';
        else if (domain.includes('sheets.google.com')) title = 'Google Sheet';
        else if (domain.includes('notion.so')) title = 'Notion Page';
        else if (domain.includes('github.com')) title = 'GitHub';
        else title = domain.charAt(0).toUpperCase() + domain.slice(1);
      }
      
      // Check if link exists with different task (we'll reuse the title if it's better)
      const existingLink = await db.links.where('url').equals(normalizedUrl).first();
      if (existingLink) {
        // Use the better title (prefer fetched title, then existing title, then fallback)
        const bestTitle = title && title !== existingLink.title && 
          (title !== domain.charAt(0).toUpperCase() + domain.slice(1)) 
          ? title 
          : existingLink.title;
        
        // Update existing link title if we got a better one
        if (title && title !== existingLink.title && 
            title !== domain.charAt(0).toUpperCase() + domain.slice(1)) {
          await db.links.update(existingLink.id!, { title });
        }
        
        // Add new link entry for this task with the best title
        await db.links.add({
          url: normalizedUrl,
          title: bestTitle,
          domain,
          sourceTaskId: taskId,
          createdAt: new Date()
        });
      } else {
        // Create new link entry with the best title we have
        await db.links.add({
          url: normalizedUrl,
          title: title || domain,
          domain,
          sourceTaskId: taskId,
          createdAt: new Date()
        });
      }
    } catch (e) {
      // Invalid URL, skip
      console.warn('Invalid URL:', url, e);
    }
  }
}
