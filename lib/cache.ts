import { Redis } from '@upstash/redis';

// Initialize Upstash Redis client
let redis: Redis | null = null;

// Check if Upstash is configured
const isUpstashConfigured = () => {
  return !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
};

// Get Redis client (lazy initialization)
const getRedisClient = () => {
  if (!isUpstashConfigured()) {
    return null;
  }

  if (!redis) {
    redis = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    });
  }

  return redis;
};

// In-memory cache fallback (when Redis not configured)
// Use global to survive hot-reload in development
const globalForCache = globalThis as unknown as {
  memoryCache: Map<string, { data: any; expiresAt: number }> | undefined;
};

const memoryCache = globalForCache.memoryCache ?? new Map<string, { data: any; expiresAt: number }>();

if (process.env.NODE_ENV !== 'production') {
  globalForCache.memoryCache = memoryCache;
}

// Clean expired items from memory cache
const cleanMemoryCache = () => {
  const now = Date.now();
  for (const [key, value] of memoryCache.entries()) {
    if (value.expiresAt < now) {
      memoryCache.delete(key);
    }
  }
};

// Cache interface
export const cache = {
  /**
   * Get value from cache
   */
  async get<T = any>(key: string): Promise<T | null> {
    const client = getRedisClient();

    if (client) {
      // Use Upstash Redis
      try {
        const value = await client.get<T>(key);
        return value;
      } catch (error) {
        console.error('Redis GET error:', error);
        return null;
      }
    } else {
      // Use in-memory cache
      cleanMemoryCache();
      const cached = memoryCache.get(key);

      if (!cached) return null;

      if (cached.expiresAt < Date.now()) {
        memoryCache.delete(key);
        return null;
      }

      return cached.data as T;
    }
  },

  /**
   * Set value in cache with TTL (time to live in seconds)
   */
  async set(key: string, value: any, ttlSeconds: number = 300): Promise<void> {
    const client = getRedisClient();

    if (client) {
      // Use Upstash Redis
      try {
        await client.setex(key, ttlSeconds, JSON.stringify(value));
      } catch (error) {
        console.error('Redis SET error:', error);
      }
    } else {
      // Use in-memory cache
      memoryCache.set(key, {
        data: value,
        expiresAt: Date.now() + (ttlSeconds * 1000)
      });
    }
  },

  /**
   * Delete value from cache
   */
  async delete(key: string): Promise<void> {
    const client = getRedisClient();

    if (client) {
      // Use Upstash Redis
      try {
        await client.del(key);
      } catch (error) {
        console.error('Redis DEL error:', error);
      }
    } else {
      // Use in-memory cache
      memoryCache.delete(key);
    }
  },

  /**
   * Delete multiple keys matching a pattern
   */
  async deletePattern(pattern: string): Promise<void> {
    const client = getRedisClient();

    if (client) {
      // Use Upstash Redis
      try {
        // Get all keys matching pattern
        const keys = await client.keys(pattern);

        if (keys && keys.length > 0) {
          // Delete all matching keys
          await client.del(...keys);
        }
      } catch (error) {
        console.error('Redis DELETE PATTERN error:', error);
      }
    } else {
      // Use in-memory cache
      const keysToDelete: string[] = [];

      // Convert pattern to regex (simple version)
      const regexPattern = pattern.replace(/\*/g, '.*');
      const regex = new RegExp(`^${regexPattern}$`);

      for (const key of memoryCache.keys()) {
        if (regex.test(key)) {
          keysToDelete.push(key);
        }
      }

      keysToDelete.forEach(key => memoryCache.delete(key));
    }
  },

  /**
   * Clear all cache
   */
  async clear(): Promise<void> {
    const client = getRedisClient();

    if (client) {
      // Use Upstash Redis
      try {
        await client.flushdb();
      } catch (error) {
        console.error('Redis CLEAR error:', error);
      }
    } else {
      // Use in-memory cache
      memoryCache.clear();
    }
  },

  /**
   * Check if Redis is being used (for debugging)
   */
  isUsingRedis(): boolean {
    return isUpstashConfigured();
  }
};

// Helper function to generate cache keys
export const cacheKeys = {
  // Board data cache key (unfiltered, shared across users)
  board: (clientId: string, boardId: string) => `board:${clientId}:${boardId}`,

  // Per-user board data cache key (filtered at query level, user-specific)
  userBoard: (clientId: string, boardId: string, userEmail: string) =>
    `board:${clientId}:${boardId}:user:${userEmail.toLowerCase()}`,

  // Attorney-patient ID mapping (long-lived, stores IDs + board metadata for fast re-fetch)
  attorneyMap: (clientId: string, boardId: string, userEmail: string) =>
    `attorney-map:${clientId}:${boardId}:${userEmail.toLowerCase()}`,

  // Per-patient board result (items linked to a specific patient on a specific board)
  patientBoard: (clientId: string, boardId: string, patientId: string, userRole?: string) =>
    `patient-board:${clientId}:${boardId}:${patientId}${userRole ? `:${userRole}` : ''}`,

  // Patient appointment summary (next/last appointment dates)
  patientAppointmentSummary: (clientId: string, patientId: string) =>
    `patient-appt-summary:${clientId}:${patientId}`,

  // Patient timeline events cache key
  patientEvents: (clientId: string, patientId: string) =>
    `patient-events:${clientId}:${patientId}`,

  // Client boards list cache key
  clientBoards: (clientId: string) => `client-boards:${clientId}`,

  // Dashboard config cache key
  dashboardConfig: (clientId: string, userRole: string) => `dashboard-config:${clientId}:${userRole}`,

  // All cache keys for a client (pattern for deletion)
  clientPattern: (clientId: string) => `*:${clientId}:*`,

  // Monday.com users for a client (for @ mentions)
  mondayUsers: (clientId: string) => `monday-users:${clientId}`,

  // All board cache keys (pattern for deletion)
  allBoardsPattern: () => `board:*`,
};
