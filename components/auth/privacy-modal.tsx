'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';

interface PrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PrivacyModal({ isOpen, onClose }: PrivacyModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold">Privacy Policy</DialogTitle>
          <DialogDescription>
            Last updated: August 2026
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-[60vh] pr-4">
          <div className="space-y-6 text-sm">
            <section>
              <h3 className="text-lg font-semibold mb-2">1. Introduction</h3>
              <p className="text-gray-600 leading-relaxed">
                CaseMovers ("we," "our," or "us") is committed to protecting your privacy and ensuring the security of your personal information. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our service.
              </p>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">2. Information We Collect</h3>
              <p className="text-gray-600 leading-relaxed mb-2">
                We collect information you provide directly to us, including:
              </p>
              <ul className="list-disc list-inside space-y-1 text-gray-600">
                <li>Name, email address, and contact information</li>
                <li>Professional credentials and organization details</li>
                <li>Case-related information and documents</li>
                <li>Communication records within the platform</li>
                <li>Usage data and activity logs</li>
              </ul>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">3. HIPAA Compliance</h3>
              <p className="text-gray-600 leading-relaxed">
                As a HIPAA-compliant platform, we maintain strict standards for handling Protected Health Information (PHI):
              </p>
              <ul className="list-disc list-inside mt-2 space-y-1 text-gray-600">
                <li>All PHI is encrypted in transit and at rest</li>
                <li>Access to PHI is restricted to authorized users only</li>
                <li>We maintain detailed audit logs of all PHI access</li>
                <li>We conduct regular security assessments</li>
                <li>We have signed Business Associate Agreements (BAAs) with all covered entities</li>
              </ul>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">4. How We Use Your Information</h3>
              <p className="text-gray-600 leading-relaxed">
                We use the information we collect to:
              </p>
              <ul className="list-disc list-inside mt-2 space-y-1 text-gray-600">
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
              <h3 className="text-lg font-semibold mb-2">5. Information Sharing</h3>
              <p className="text-gray-600 leading-relaxed">
                We do not sell, trade, or rent your personal information. We may share your information only in the following circumstances:
              </p>
              <ul className="list-disc list-inside mt-2 space-y-1 text-gray-600">
                <li>With your consent or at your direction</li>
                <li>With authorized users within your organization</li>
                <li>To comply with legal obligations or court orders</li>
                <li>To protect our rights, privacy, safety, or property</li>
                <li>In connection with a merger or acquisition</li>
              </ul>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">6. Data Security</h3>
              <p className="text-gray-600 leading-relaxed">
                We implement comprehensive security measures:
              </p>
              <ul className="list-disc list-inside mt-2 space-y-1 text-gray-600">
                <li>Industry-standard encryption (256-bit SSL/TLS)</li>
                <li>Secure data centers with 24/7 monitoring</li>
                <li>Regular security audits and penetration testing</li>
                <li>Employee training on data protection</li>
                <li>Incident response procedures</li>
                <li>Multi-factor authentication options</li>
              </ul>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">7. Data Retention</h3>
              <p className="text-gray-600 leading-relaxed">
                We retain your information for as long as necessary to provide our services and comply with legal obligations. When data is no longer needed, we securely delete or anonymize it according to industry best practices.
              </p>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">8. Your Rights</h3>
              <p className="text-gray-600 leading-relaxed">
                You have the right to:
              </p>
              <ul className="list-disc list-inside mt-2 space-y-1 text-gray-600">
                <li>Access your personal information</li>
                <li>Correct inaccurate data</li>
                <li>Request deletion of your data</li>
                <li>Object to certain uses of your information</li>
                <li>Export your data in a portable format</li>
                <li>Withdraw consent where applicable</li>
              </ul>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">9. Cookies and Tracking</h3>
              <p className="text-gray-600 leading-relaxed">
                We use cookies and similar tracking technologies to improve your experience. You can control cookie preferences through your browser settings. Essential cookies required for service functionality cannot be disabled.
              </p>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">10. Children's Privacy</h3>
              <p className="text-gray-600 leading-relaxed">
                Our service is not intended for children under 18. We do not knowingly collect personal information from children. If we learn we have collected such information, we will promptly delete it.
              </p>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">11. International Data Transfers</h3>
              <p className="text-gray-600 leading-relaxed">
                Your information may be transferred to and processed in countries other than your own. We ensure appropriate safeguards are in place to protect your information in accordance with this Privacy Policy.
              </p>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">12. Changes to This Policy</h3>
              <p className="text-gray-600 leading-relaxed">
                We may update this Privacy Policy periodically. We will notify you of any material changes by posting the new policy on this page and updating the "Last updated" date.
              </p>
            </section>

            <section>
              <h3 className="text-lg font-semibold mb-2">13. Contact Us</h3>
              <p className="text-gray-600 leading-relaxed">
                If you have questions about this Privacy Policy or our practices, please contact us:
              </p>
              <p className="text-gray-600 mt-2">
                Email: alex@casemovers.com
              </p>
            </section>
          </div>
        </ScrollArea>
        <div className="mt-6 flex justify-end">
          <Button onClick={onClose}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}