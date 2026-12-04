import { Link } from 'react-router-dom';
import ApperIcon from '@/components/ApperIcon';
import { APP_CONFIG } from '@/config/app.config';

export default function AuthLayout({ children, title, description, icon }) {
  return (
    <div className="relative min-h-svh flex flex-col items-center justify-center py-12 px-4">
      <Link
        to="/"
        className="absolute left-4 top-4 z-10 inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-3.5 py-2 text-xs font-semibold text-muted-foreground shadow-sm backdrop-blur transition-colors hover:border-primary/30 hover:text-primary sm:left-6 sm:top-6 sm:text-sm"
      >
        <ApperIcon name="ArrowLeft" size={16} />
        होम पर वापस जाएँ
      </Link>
      <div className="w-full max-w-[28rem]">
        <div className="flex flex-col items-center gap-3 mb-6">
          <div className="size-16 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
            <ApperIcon name={icon ?? APP_CONFIG.icon} size={28} className="text-primary-foreground" />
          </div>
          <div className="text-center">
            <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
            {description && (
              <p className="text-sm text-muted-foreground mt-1">{description}</p>
            )}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
