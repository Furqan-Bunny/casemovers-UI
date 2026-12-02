// Extension SSO Helper Script
// This script helps with SSO between CaseMover portal and extension

(function() {
    'use strict';
    
    // Only run on CaseMover portal
    if (!window.location.hostname.includes('casemovers.com') && 
        !window.location.hostname.includes('case-mover.vercel.app') && 
        !window.location.hostname.includes('localhost')) {
        return;
    }
    
    // SSO Helper initialized
    
    // Function to check and broadcast auth status
    async function checkAndBroadcastAuth() {
        let authData = null;
        
        // First, check if we have an admin session by making a verify call
        try {
            const verifyResponse = await fetch('/api/admin/verify-session', {
                method: 'GET',
                credentials: 'include'
            });
            
            if (verifyResponse.ok) {
                const sessionData = await verifyResponse.json();
                if (sessionData.valid) {
                    // Admin session detected
                    authData = {
                        type: 'CASEMOVER_SSO_STATUS',
                        authenticated: true,
                        isAdmin: true,
                        isMedicalPractice: false,
                        email: sessionData.admin?.email || 'admin@casemovers.com',
                        role: 'super_admin',
                        timestamp: Date.now()
                    };
                }
            }
        } catch (e) {
            // Admin session check failed
        }
        
        // If no admin session, check for Medical Practice session
        if (!authData) {
            try {
                const practiceVerifyResponse = await fetch('/api/practice/verify-session', {
                    method: 'GET',
                    credentials: 'include'
                });

                if (practiceVerifyResponse.ok) {
                    const practiceData = await practiceVerifyResponse.json();
                    if (practiceData.valid) {
                        // Medical Practice session detected
                        authData = {
                            type: 'CASEMOVER_SSO_STATUS',
                            authenticated: true,
                            isAdmin: false,
                            isMedicalPractice: true,
                            email: practiceData.practice?.email,
                            clientId: practiceData.practice?.clientId,
                            practiceName: practiceData.practice?.practiceName,
                            role: 'medical_practice',
                            timestamp: Date.now()
                        };
                    }
                }
            } catch (e) {
                // Practice session check failed
            }
        }

        // If no admin or practice session, check for Internal User session
        if (!authData) {
            try {
                const internalVerifyResponse = await fetch('/api/auth/internal-user/verify-session', {
                    method: 'GET',
                    credentials: 'include'
                });

                if (internalVerifyResponse.ok) {
                    const internalData = await internalVerifyResponse.json();
                    if (internalData.valid) {
                        // Internal User session detected
                        authData = {
                            type: 'CASEMOVER_SSO_STATUS',
                            authenticated: true,
                            isAdmin: false,
                            isMedicalPractice: false,
                            isInternalUser: true,
                            email: internalData.user?.email,
                            clientId: internalData.user?.clientId,
                            clientName: internalData.user?.clientName,
                            role: 'internal', // Main role
                            internalRole: internalData.user?.role, // 'provider' or 'non-provider'
                            timestamp: Date.now()
                        };
                    }
                }
            } catch (e) {
                // Internal user session check failed
            }
        }

        // If no admin, practice, or internal session, check for External User session
        if (!authData) {
            try {
                const externalVerifyResponse = await fetch('/api/auth/external-user/verify-session', {
                    method: 'GET',
                    credentials: 'include'
                });

                if (externalVerifyResponse.ok) {
                    const externalData = await externalVerifyResponse.json();
                    if (externalData.valid) {
                        // External User session detected
                        authData = {
                            type: 'CASEMOVER_SSO_STATUS',
                            authenticated: true,
                            isAdmin: false,
                            isMedicalPractice: false,
                            isExternalUser: true,
                            email: externalData.user?.email,
                            clientId: externalData.user?.clientId,
                            clientName: externalData.user?.clientName,
                            role: externalData.user?.role, // 'provider' or 'non-provider'
                            timestamp: Date.now()
                        };
                    }
                }
            } catch (e) {
                // External user session check failed
            }
        }
        
        // If no admin session, check for Firebase auth
        if (!authData) {
            const firebaseAuth = localStorage.getItem('firebase:authUser:AIzaSyDxiT4RyBJJtu5jHajdUS7SMaUIIt6tEGc:[DEFAULT]');
            
            if (firebaseAuth) {
                try {
                    const userData = JSON.parse(firebaseAuth);
                    authData = {
                        type: 'CASEMOVER_SSO_STATUS',
                        authenticated: true,
                        isAdmin: false,
                        isMedicalPractice: false, // Will be updated after checking
                        email: userData.email,
                        uid: userData.uid,
                        timestamp: Date.now()
                    };
                    
                    // Check if this is a Medical Practice user by checking their custom claims
                    // The custom claims are set when they login via practice login
                    if (userData.customClaims) {
                        if (userData.customClaims.role === 'practice_admin' || userData.customClaims.role === 'medical_practice') {
                            authData.isMedicalPractice = true;
                            authData.role = 'medical_practice';
                            authData.clientId = userData.customClaims.clientId;
                        }
                    }
                } catch (e) {
                    // Error parsing Firebase auth
                }
            }
        }
        
        if (authData) {
            // Broadcasting auth status
            
            // Send to extension via postMessage
            window.postMessage(authData, window.location.origin);
            
            // Also try direct extension messaging if available
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                // Get all installed extensions and try to send message
                try {
                    // Extension IDs to try (add your extension ID here)
                    const extensionIds = [
                        'YOUR_EXTENSION_ID_HERE' // Replace with actual extension ID
                    ];
                    
                    extensionIds.forEach(id => {
                        chrome.runtime.sendMessage(id, authData, function(response) {
                            if (chrome.runtime.lastError) {
                                // Extension not installed or not responding
                            } else {
                                // Extension responded
                            }
                        });
                    });
                } catch (e) {
                    // Direct messaging not available
                }
            }
        } else {
            // No auth session found
        }
    }
    
    // Check on page load
    setTimeout(checkAndBroadcastAuth, 500);

    // On page load, ask extension if user is logged in (ONLY on signin page)
    // Don't run this on dashboard pages to avoid loops
    const isDashboardPage = window.location.pathname.startsWith('/dashboard');
    const isSigninPage = window.location.pathname.includes('/auth/signin') && !isDashboardPage;

    console.log('[SSO Helper] Page check:', {
        pathname: window.location.pathname,
        isDashboardPage: isDashboardPage,
        isSigninPage: isSigninPage
    });

    if (isSigninPage) {
        setTimeout(() => {
            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
                try {
                    // Send message to extension asking for auth status
                    chrome.runtime.sendMessage({
                        type: 'PORTAL_CHECK_EXTENSION_AUTH',
                        timestamp: Date.now()
                    }, function(response) {
                        if (chrome.runtime.lastError) {
                            // Extension not responding, ignore
                            console.log('[SSO Helper] Extension not responding to auth check');
                        } else if (response && response.authenticated && response.token) {
                            // Extension has a logged in user, trigger reverse SSO
                            console.log('[SSO Helper] Extension user detected, triggering auto-login');
                            window.postMessage({
                                type: 'EXTENSION_AUTH_SUCCESS',
                                data: {
                                    email: response.email,
                                    token: response.token,
                                    user: response.user
                                }
                            }, window.location.origin);
                        }
                    });
                } catch (e) {
                    // Chrome API not available
                    console.log('[SSO Helper] Chrome runtime API not available');
                }
            }
        }, 1000); // Wait 1 second for page to settle
    } else {
        console.log('[SSO Helper] Not on signin page, skipping extension auth check');
    }

    // Listen for chrome messages from extension (converted to window messages)
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            console.log('[SSO Helper] Received chrome message:', message.type);

            // When extension logs in, forward the message to window
            if (message.type === 'EXTENSION_LOGIN_SUCCESS') {
                console.log('[SSO Helper] Extension login detected, triggering auto-login on portal');
                // Convert chrome message to window message that reverse-sso script can handle
                window.postMessage({
                    type: 'EXTENSION_AUTH_SUCCESS',
                    data: message.data
                }, window.location.origin);
            }
        });
    }

    // Also check when extension asks
    window.addEventListener('message', function(event) {
        if (event.origin !== window.location.origin) return;

        if (event.data && event.data.type === 'CASEMOVER_CHECK_SSO') {
            // Extension requested SSO check
            checkAndBroadcastAuth();
        }
    });
    
    // Listen for storage changes (login/logout) - for Firebase auth
    window.addEventListener('storage', function(event) {
        if (event.key?.includes('firebase:authUser')) {
            // Firebase auth changed
            
            // Check if it's a logout (value is null or empty)
            if (!event.newValue) {
                // Firebase logout detected, broadcasting logout
                window.postMessage({
                    type: 'CASEMOVER_SSO_LOGOUT',
                    timestamp: Date.now()
                }, window.location.origin);
            } else {
                // It's a login
                setTimeout(checkAndBroadcastAuth, 100);
            }
        }
    });
    
    // Also check periodically for session changes (since they use cookies)
    let lastAuthState = null;
    let lastAuthRole = null;
    setInterval(async () => {
        let currentAuthState = false;
        let currentAuthRole = null;
        
        // Check admin session first
        try {
            const response = await fetch('/api/admin/verify-session', {
                method: 'GET', 
                credentials: 'include'
            });
            const data = response.ok ? await response.json() : { valid: false };
            if (data.valid) {
                currentAuthState = true;
                currentAuthRole = 'admin';
            }
        } catch (e) {
            // Admin check failed
        }
        
        // If no admin session, check practice session
        if (!currentAuthState) {
            try {
                const response = await fetch('/api/practice/verify-session', {
                    method: 'GET',
                    credentials: 'include'
                });
                const data = response.ok ? await response.json() : { valid: false };
                if (data.valid) {
                    currentAuthState = true;
                    currentAuthRole = 'medical_practice';
                }
            } catch (e) {
                // Practice check failed
            }
        }

        // If no admin or practice session, check internal user session
        if (!currentAuthState) {
            try {
                const response = await fetch('/api/auth/internal-user/verify-session', {
                    method: 'GET',
                    credentials: 'include'
                });
                const data = response.ok ? await response.json() : { valid: false };
                if (data.valid) {
                    currentAuthState = true;
                    currentAuthRole = 'internal_' + (data.user?.role || 'user');
                }
            } catch (e) {
                // Internal user check failed
            }
        }

        // If no admin, practice, or internal session, check external user session
        if (!currentAuthState) {
            try {
                const response = await fetch('/api/auth/external-user/verify-session', {
                    method: 'GET',
                    credentials: 'include'
                });
                const data = response.ok ? await response.json() : { valid: false };
                if (data.valid) {
                    currentAuthState = true;
                    currentAuthRole = data.user?.role || 'external_user';
                }
            } catch (e) {
                // External user check failed
            }
        }
        
        // Check if auth state or role changed
        if (currentAuthState !== lastAuthState || currentAuthRole !== lastAuthRole) {
            lastAuthState = currentAuthState;
            lastAuthRole = currentAuthRole;
            
            if (!currentAuthState) {
                // User logged out - send logout message
                // Broadcasting logout event
                window.postMessage({
                    type: 'CASEMOVER_SSO_LOGOUT',
                    timestamp: Date.now()
                }, window.location.origin);
            } else {
                // User logged in - send auth status
                checkAndBroadcastAuth();
            }
        }
    }, 3000); // Check every 3 seconds for quicker logout detection
})();