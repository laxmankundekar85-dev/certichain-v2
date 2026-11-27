import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Shield, CheckCircle, Zap, ArrowRight, Lock, Building2, QrCode } from 'lucide-react';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-certichain-950 via-certichain-900 to-certichain-800">
      <nav className="border-b border-white/10">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <Shield className="h-7 w-7 text-certichain-400" />
            <span className="text-xl font-bold text-white">CertiChain V2</span>
          </Link>
          <div className="flex items-center gap-5">
            <Link to="/about" className="hidden sm:inline text-sm text-white/70 hover:text-white transition-colors">
              About
            </Link>
            <Link to="/how-it-works" className="hidden sm:inline text-sm text-white/70 hover:text-white transition-colors">
              How It Works
            </Link>
            <Link to="/verify" className="text-sm text-white/70 hover:text-white transition-colors">
              Verify Certificate
            </Link>
            <Link
              to="/register-institution"
              className="hidden md:inline text-sm text-certichain-300 hover:text-white transition-colors"
            >
              Register College
            </Link>
            <Link
              to="/login"
              className="bg-certichain-500 hover:bg-certichain-400 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </nav>

      <section className="container mx-auto px-6 py-20 text-center">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="inline-flex items-center gap-2 bg-certichain-500/20 border border-certichain-500/30 rounded-full px-4 py-2 text-certichain-300 text-sm mb-8">
            <Lock className="h-4 w-4" />
            <span>Powered by Ethereum Smart Contracts &amp; SHA-256</span>
          </div>

          <h1 className="text-5xl md:text-7xl font-bold text-white mb-6 leading-tight">
            Academic Certificates
            <br />
            <span className="text-certichain-400">You Can Trust</span>
          </h1>

          <p className="text-xl text-white/70 max-w-2xl mx-auto mb-10">
            CertiChain V2 issues, manages, and verifies academic credentials across multiple
            institutions using tamper-evident SHA-256 hashes anchored on Ethereum.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              to="/verify"
              className="bg-certichain-500 hover:bg-certichain-400 text-white px-8 py-4 rounded-xl font-semibold text-lg transition-all flex items-center justify-center gap-2 group"
            >
              <QrCode className="h-5 w-5" />
              Verify a Certificate
              <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link
              to="/register-institution"
              className="border border-white/25 hover:border-white/50 text-white px-8 py-4 rounded-xl font-semibold text-lg transition-colors flex items-center justify-center gap-2"
            >
              <Building2 className="h-5 w-5" />
              Register Institution
            </Link>
          </div>
        </motion.div>
      </section>

      <section className="container mx-auto px-6 py-16">
        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              icon: <Shield className="h-8 w-8 text-certichain-400" />,
              title: 'Tamper-Evident Hashing',
              desc: 'SHA-256 fingerprints of exact certificate PDFs are stored on-chain. Modifying a single byte invalidates the hash.',
            },
            {
              icon: <Zap className="h-8 w-8 text-certichain-400" />,
              title: 'Instant Public Verification',
              desc: 'Companies verify via QR code, Certificate ID, or PDF upload without waiting on manual university emails.',
            },
            {
              icon: <CheckCircle className="h-8 w-8 text-certichain-400" />,
              title: 'Multi-Institution Isolation',
              desc: 'Super Admins approve colleges while each institution manages only its own students, issuance, and revocations.',
            },
          ].map((feature, i) => (
            <div
              key={i}
              className="bg-white/5 border border-white/10 rounded-2xl p-8 hover:bg-white/10 transition-colors"
            >
              <div className="mb-4">{feature.icon}</div>
              <h3 className="text-xl font-semibold text-white mb-2">{feature.title}</h3>
              <p className="text-white/65">{feature.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/10 py-8 text-center">
        <p className="text-white/45 text-sm">
          CertiChain V2 · Ethereum · NestJS · React · PostgreSQL
        </p>
      </footer>
    </div>
  );
}
