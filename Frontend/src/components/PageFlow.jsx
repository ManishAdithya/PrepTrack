import React from "react";
import { motion } from "framer-motion";

// Page changes in every portal: a surge of current runs along the top while the new page rises into place.
export default function PageFlow({ id, children, className = "" }) {
  return (
    <>
      <div key={`surge-${id}`} aria-hidden="true" className="surge pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] bg-gradient-to-r from-accent/0 via-accent to-white shadow-[0_0_18px_2px_rgb(var(--accent)/0.7)]" />
      <motion.div
        key={id}
        initial={{ opacity: 0, y: 40, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className={className}
      >
        {children}
      </motion.div>
    </>
  );
}
