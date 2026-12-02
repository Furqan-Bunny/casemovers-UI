// Extension Reverse SSO Handler
// This script handles login from extension to portal

(function() {
    'use strict';


    // Only run on CaseMover portal
    if (!window.location.hostname.includes('casemovers.com') &&
        !window.location.hostname.includes('case-movers.vercel.app') &&
        !window.location.hostname.includes('localhost')) {
        return;
    }

    // Flag to prevent multiple SSO attempts
    let ssoInProgress = false;

    // Check if we're on dashboard - if so, don't do reverse SSO
    const isDashboard = window.location.pathname.startsWith('/dashboard');
    if (isDashboard) {
        console.log('[Reverse SSO] Already on dashboard, skipping SSO setup');
        return; // Exit early, don't set up listeners
    }

    // Check if SSO was already attempted in this session
    if (sessionStorage.getItem('ssoAttempted') === 'true') {
        console.log('[Reverse SSO] SSO already attempted in this session, skipping');
        ssoInProgress = true;
    }

    // Listen for extension auth success messages
    window.addEventListener('message', async function(event) {

        // Only accept messages from same origin
        if (event.origin !== window.location.origin) return;

        // Check for extension auth success message
        if (event.data && event.data.type === 'EXTENSION_AUTH_SUCCESS') {
            // Extension has successfully logged in, perform portal login

            // Double check - don't do SSO if already on dashboard
            if (window.location.pathname.startsWith('/dashboard')) {
                console.log('[Reverse SSO] Already on dashboard, ignoring SSO event');
                return;
            }

            // Check if SSO is already in progress
            if (ssoInProgress) {
                console.log('[Reverse SSO] SSO already in progress, ignoring duplicate event');
                return;
            }

            ssoInProgress = true;
            sessionStorage.setItem('ssoAttempted', 'true');

            const { email, token, user } = event.data.data;
            const role = user?.role || 'user';

            // For admin, medical practice, internal users, and external users - create session via API
            if (role === 'super_admin' || role === 'admin' || role === 'medical_practice' || role === 'internal' || role === 'provider' || role === 'non-provider') {
                // Create session via API
                (async () => {
                    try {
                        const isAdmin = role === 'super_admin' || role === 'admin';

                        const response = await fetch('/api/extension/auth/portal-login', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json'
                            },
                            credentials: 'include',
                            body: JSON.stringify({
                                email: email,
                                token: token,
                                isAdmin: isAdmin,
                                user: user
                            })
                        });

                        if (response.ok) {
                            const data = await response.json();
                            console.log('[Reverse SSO] Portal login successful:', data);

                            // Clear SSO flag on success
                            sessionStorage.removeItem('ssoAttempted');

                            // Redirect directly to dashboard (session cookie is already set)
                            if (data.redirectTo) {
                                console.log('[Reverse SSO] Redirecting to:', data.redirectTo);
                                window.location.href = data.redirectTo;
                            } else {
                                // Fallback to default dashboard
                                window.location.href = '/dashboard';
                            }
                        } else {
                            console.error('[Reverse SSO] Failed to create session:', response.status);
                            ssoInProgress = false;
                            // Fallback: store in sessionStorage for retry on page load
                            sessionStorage.setItem('extensionAuthToken', token);
                            sessionStorage.setItem('extensionAuthEmail', email);
                            sessionStorage.setItem('extensionAuthRole', role);
                            sessionStorage.setItem('extensionAuthUser', JSON.stringify(user));
                            window.location.reload();
                        }
                    } catch (error) {
                        console.error('[Reverse SSO] Error creating session:', error);
                        ssoInProgress = false;
                        // Fallback: store in sessionStorage for retry on page load
                        sessionStorage.setItem('extensionAuthToken', token);
                        sessionStorage.setItem('extensionAuthEmail', email);
                        sessionStorage.setItem('extensionAuthRole', role);
                        sessionStorage.setItem('extensionAuthUser', JSON.stringify(user));
                        window.location.reload();
                    }
                })();
            } else {
                // Regular users - use Firebase auth
                sessionStorage.setItem('extensionAuthToken', token);
                sessionStorage.setItem('extensionAuthEmail', email);
                sessionStorage.setItem('extensionAuthRole', role);
                window.location.href = '/dashboard';
            }
        }
    });
    
    // Check on page load if we have extension auth token
    window.addEventListener('DOMContentLoaded', async function() {
        
        const token = sessionStorage.getItem('extensionAuthToken');
        const email = sessionStorage.getItem('extensionAuthEmail');
        const role = sessionStorage.getItem('extensionAuthRole');
        const userStr = sessionStorage.getItem('extensionAuthUser');

        console.log('[Reverse SSO] Page load check:', { hasToken: !!token, hasEmail: !!email, role });

        if (token && email) {
            // Clear the temporary storage
            sessionStorage.removeItem('extensionAuthToken');
            sessionStorage.removeItem('extensionAuthEmail');
            sessionStorage.removeItem('extensionAuthRole');
            sessionStorage.removeItem('extensionAuthUser');

            let user = null;
            try {
                user = userStr ? JSON.parse(userStr) : null;
            } catch (e) {
                console.error('[Reverse SSO] Failed to parse user data');
            }

            // Perform auto-login based on user type
            if (role === 'super_admin' || role === 'admin' || role === 'medical_practice' || role === 'internal' || role === 'provider' || role === 'non-provider') {
                // Create session via API
                try {
                    const isAdmin = role === 'super_admin' || role === 'admin';

                    const response = await fetch('/api/extension/auth/portal-login', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        credentials: 'include',
                        body: JSON.stringify({
                            email: email,
                            token: token,
                            isAdmin: isAdmin,
                            user: user
                        })
                    });

                    if (response.ok) {
                        const data = await response.json();
                        console.log('[Reverse SSO] Page load login successful:', data);

                        // Redirect directly to dashboard
                        if (data.redirectTo) {
                            console.log('[Reverse SSO] Redirecting to:', data.redirectTo);
                            window.location.href = data.redirectTo;
                        } else {
                            window.location.href = '/dashboard';
                        }
                    } else {
                        console.error('[Reverse SSO] Page load login failed:', response.status);
                    }
                } catch (error) {
                    console.error('[Reverse SSO] Page load login error:', error);
                }
            } else {
                // Regular user login - use Firebase custom token
                try {
                    // Load Firebase if not already loaded
                    if (typeof firebase === 'undefined') {
                        // Firebase might not be loaded on all pages
                        // In that case, just reload to login page
                        window.location.href = '/auth/signin?sso=extension';
                        return;
                    }

                    // Sign in with custom token
                    await firebase.auth().signInWithCustomToken(token);

                    // Redirect to appropriate dashboard
                    window.location.href = '/dashboard';
                } catch (error) {
                    // If Firebase login fails, redirect to login page
                    console.error('[Reverse SSO] Firebase login failed:', error);
                    window.location.href = '/auth/signin?sso=extension';
                }
            }
        }
    });
})();