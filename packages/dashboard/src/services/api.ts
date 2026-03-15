import { isTauriApp, platformFetch, getApiPort, getApiToken } from '@/lib/platform';

// Default API configuration
const API_PORT = parseInt(import.meta.env.VITE_ORKEE_API_PORT || '4001');
const DEFAULT_API_BASE_URL = import.meta.env.VITE_API_URL || `http://localhost:${API_PORT}`;

// Cache for the dynamically determined API base URL
let cachedApiBaseUrl: string | null = null;

/**
 * Get the appropriate API base URL based on the platform
 * In web mode: uses generated port config or env var (direct connection)
 * In desktop mode: queries Tauri for the dynamic port and connects directly
 */
export async function getApiBaseUrl(): Promise<string> {
  // Return cached value if available
  if (cachedApiBaseUrl) {
    return cachedApiBaseUrl;
  }

  if (isTauriApp()) {
    try {
      // Get the dynamically assigned port from Tauri
      const port = await getApiPort();
      cachedApiBaseUrl = `http://localhost:${port}`;
      return cachedApiBaseUrl;
    } catch (error) {
      console.error('[API] ✗ Failed to get API port from Tauri:', error);
      // Fallback to default
      cachedApiBaseUrl = DEFAULT_API_BASE_URL;
      console.warn(`[API] Falling back to default: ${cachedApiBaseUrl}`);
      return cachedApiBaseUrl;
    }
  }

  // Web mode: use env var or default
  cachedApiBaseUrl = DEFAULT_API_BASE_URL;
  return cachedApiBaseUrl;
}

export interface ApiResponse<T> {
  data: T;
  error?: string;
}

// Cached CSRF token (fetched once, reused for all mutations)
let cachedCsrfToken: string | null = null;

async function fetchCsrfToken(): Promise<string | null> {
  if (cachedCsrfToken) return cachedCsrfToken;
  try {
    const baseUrl = await getApiBaseUrl();
    const apiToken = await getApiToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiToken) headers['X-API-Token'] = apiToken;
    const response = await platformFetch(`${baseUrl}/api/csrf-token`, { method: 'GET', headers });
    if (response.ok) {
      const json = await response.json();
      cachedCsrfToken = json.csrf_token ?? json.data?.csrf_token ?? null;
      return cachedCsrfToken;
    }
  } catch {
    // CSRF fetch failure is non-fatal for local development
  }
  return null;
}

export class ApiClient {
  private baseURL: Promise<string>;

  constructor(baseURL?: string) {
    this.baseURL = baseURL ? Promise.resolve(baseURL) : getApiBaseUrl();
  }

  private async addCsrfHeader(headers: Record<string, string>): Promise<void> {
    const csrfToken = await fetchCsrfToken();
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
  }

  async get<T>(endpoint: string): Promise<ApiResponse<T>> {
    try {
      const baseUrl = await this.baseURL;
      const token = await getApiToken();

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['X-API-Token'] = token;
      }

      const response = await platformFetch(`${baseUrl}${endpoint}`, {
        method: 'GET',
        headers,
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication failed. Please restart the Orkee server.');
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const json = await response.json();
      return { data: json, error: json.error };
    } catch (error) {
      console.error(`API GET error for ${endpoint}:`, error);
      return {
        data: null as unknown as T,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async post<T>(endpoint: string, body: unknown): Promise<ApiResponse<T>> {
    try {
      const baseUrl = await this.baseURL;
      const token = await getApiToken();

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['X-API-Token'] = token;
      }
      await this.addCsrfHeader(headers);

      const response = await platformFetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication failed. Please restart the Orkee server.');
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const json = await response.json();
      return { data: json, error: json.error };
    } catch (error) {
      console.error(`API POST error for ${endpoint}:`, error);
      return {
        data: null as unknown as T,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async put<T>(endpoint: string, body: unknown): Promise<ApiResponse<T>> {
    try {
      const baseUrl = await this.baseURL;
      const token = await getApiToken();

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['X-API-Token'] = token;
      }
      await this.addCsrfHeader(headers);

      const response = await platformFetch(`${baseUrl}${endpoint}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication failed. Please restart the Orkee server.');
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const json = await response.json();
      return { data: json, error: json.error };
    } catch (error) {
      console.error(`API PUT error for ${endpoint}:`, error);
      return {
        data: null as unknown as T,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async delete<T>(endpoint: string): Promise<ApiResponse<T>> {
    try {
      const baseUrl = await this.baseURL;
      const token = await getApiToken();

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (token) {
        headers['X-API-Token'] = token;
      }
      await this.addCsrfHeader(headers);

      const response = await platformFetch(`${baseUrl}${endpoint}`, {
        method: 'DELETE',
        headers,
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication failed. Please restart the Orkee server.');
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const json = await response.json();
      return { data: json, error: json.error };
    } catch (error) {
      console.error(`API DELETE error for ${endpoint}:`, error);
      return {
        data: null as unknown as T,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

export const apiClient = new ApiClient();

// Generic API request function for consistent response handling
export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; error?: string }> {
  try {
    // Include both API token (for Tauri) and auth token (for cloud features)
    const accessToken = localStorage.getItem('orkee_access_token');
    const apiToken = await getApiToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (apiToken) {
      headers['X-API-Token'] = apiToken;
    }

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    // Include CSRF token for state-changing requests
    const method = (options.method || 'GET').toUpperCase();
    if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
      const csrfToken = await fetchCsrfToken();
      if (csrfToken) {
        headers['X-CSRF-Token'] = csrfToken;
      }
    }

    const baseUrl = await getApiBaseUrl();
    const response = await platformFetch(`${baseUrl}${url}`, {
      ...options,
      headers,
    });

    const result = await response.json();

    if (!response.ok) {
      if (response.status === 401) {
        return {
          success: false,
          error: 'Authentication failed. Please restart the Orkee server.',
        };
      }
      return {
        success: false,
        error: result.error || `HTTP error! status: ${response.status}`,
      };
    }

    // If the API already returns {success, data}, unwrap it
    // Otherwise, wrap the raw result
    if (result && typeof result === 'object' && 'success' in result && 'data' in result) {
      return result as { success: boolean; data?: T; error?: string };
    }

    return {
      success: true,
      data: result,
    };
  } catch (error) {
    console.error(`API request error for ${url}:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}


// Alias for convenience
export { apiRequest as api };
