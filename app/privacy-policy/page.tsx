import Image from 'next/image';
import Link from 'next/link';

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/auth/signin">
            <Image
              src="/logo.png"
              alt="CaseMovers Logo"
              width={180}
              height={48}
              className="object-contain"
            />
          </Link>
          <Link
            href="/auth/signin"
            className="text-sm text-gray-600 hover:text-gray-900 underline underline-offset-2"
          >
            Back to Sign In
          </Link>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 py-10">
        <div className="bg-white rounded-lg shadow-sm p-8 md:p-12">
          <h1 className="text-3xl font-bold text-gray-900 mb-1">Privacy Policy</h1>
          <p className="text-sm text-gray-500 mb-8">Last updated: August 2026</p>

          <div className="space-y-8 text-sm text-gray-600 leading-relaxed">
            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">1. Introduction</h2>
              <p>
                CaseMovers (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;) is committed to protecting your privacy and ensuring the security of your personal information. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our service.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">2. Information We Collect</h2>
              <p className="mb-2">We collect information you provide directly to us, including:</p>
              <ul className="list-disc list-inside space-y-1">
                <li>Name, email address, and contact information</li>
                <li>Professional credentials and organization details</li>
                <li>Case-related information and documents</li>
                <li>Communication records within the platform</li>
                <li>Usage data and activity logs</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">3. HIPAA Compliance</h2>
              <p>As a HIPAA-compliant platform, we maintain strict standards for handling Protected Health Information (PHI):</p>
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>All PHI is encrypted in transit and at rest</li>
                <li>Access to PHI is restricted to authorized users only</li>
                <li>We maintain detailed audit logs of all PHI access</li>
                <li>We conduct regular security assessments</li>
                <li>We have signed Business Associate Agreements (BAAs) with all covered entities</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">4. How We Use Your Information</h2>
              <p>We use the information we collect to:</p>
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>Provide, maintain, and improve our services</li>
                <li>Process transactions and send related information</li>
                <li>Send technical notices and support messages</li>
                <li>Respond to your comments and questions</li>
                <li>Monitor and analyze usage patterns</li>
                <li>Detect, prevent, and address technical issues</li>
                <li>Comply with legal obligations</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">5. Information Sharing</h2>
              <p>We do not sell, trade, or rent your personal information. We may share your information only in the following circumstances:</p>
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>With your consent or at your direction</li>
                <li>With authorized users within your organization</li>
                <li>To comply with legal obligations or court orders</li>
                <li>To protect our rights, privacy, safety, or property</li>
                <li>In connection with a merger or acquisition</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">6. Data Security</h2>
              <p>We implement comprehensive security measures:</p>
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>Industry-standard encryption (256-bit SSL/TLS)</li>
                <li>Secure data centers with 24/7 monitoring</li>
                <li>Regular security audits and penetration testing</li>
                <li>Employee training on data protection</li>
                <li>Incident response procedures</li>
                <li>Multi-factor authentication options</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">7. Data Retention</h2>
              <p>We retain your information for as long as necessary to provide our services and comply with legal obligations. When data is no longer needed, we securely delete or anonymize it according to industry best practices.</p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">8. Your Rights</h2>
              <p>You have the right to:</p>
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>Access your personal information</li>
                <li>Correct inaccurate data</li>
                <li>Request deletion of your data</li>
                <li>Object to certain uses of your information</li>
                <li>Export your data in a portable format</li>
                <li>Withdraw consent where applicable</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">9. Cookies and Tracking</h2>
              <p>We use cookies and similar tracking technologies to improve your experience. You can control cookie preferences through your browser settings. Essential cookies required for service functionality cannot be disabled.</p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">10. Children&apos;s Privacy</h2>
              <p>Our service is not intended for children under 18. We do not knowingly collect personal information from children. If we learn we have collected such information, we will promptly delete it.</p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">11. International Data Transfers</h2>
              <p>Your information may be transferred to and processed in countries other than your own. We ensure appropriate safeguards are in place to protect your information in accordance with this Privacy Policy.</p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">12. Changes to This Policy</h2>
              <p>We may update this Privacy Policy periodically. We will notify you of any material changes by posting the new policy on this page and updating the &quot;Last updated&quot; date.</p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">13. Contact Us</h2>
              <p>If you have questions about this Privacy Policy or our practices, please contact us:</p>
              <p className="mt-2">Email: alex@casemovers.com</p>
            </section>
          </div>
        </div>

        {/* Footer link to Terms */}
        <div className="text-center mt-6 text-xs text-gray-500">
          <Link href="/terms-of-service" className="underline underline-offset-2 hover:text-gray-700">
            Terms of Service
          </Link>
        </div>
      </div>
    </div>
  );
}
