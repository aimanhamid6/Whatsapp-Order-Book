import { ChatImport } from "../lib/api";
import { Icon } from "./icons";
import { EmptyState, StatusBadge } from "./ui";

function formatDate(value?: string) {
  if (!value) return "Date not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date not provided" : new Intl.DateTimeFormat("en-PK", { dateStyle: "medium" }).format(date);
}

export function ImportList({ imports, onOpen, emptyTitle = "No chats imported", emptyDetail = "Upload a WhatsApp TXT export to start your order book." }: {
  imports: ChatImport[];
  onOpen: (item: ChatImport) => void;
  emptyTitle?: string;
  emptyDetail?: string;
}) {
  if (!imports.length) return <EmptyState icon="chat" title={emptyTitle} detail={emptyDetail} />;
  return (
    <ul className="import-list">
      {imports.map((item) => (
        <li className="import-row" key={item.import_id}>
          <div className="import-row__file">
            <span className="import-row__icon"><Icon name="file" size={19} /></span>
            <span className="import-row__copy"><strong title={item.filename}>{item.filename}</strong><small>{item.total_messages.toLocaleString()} messages · {formatDate(item.uploaded_at)}</small></span>
          </div>
          <StatusBadge status={item.status} />
          <button type="button" className="link-button" onClick={() => onOpen(item)}>Open<Icon name="arrow" size={16} /></button>
        </li>
      ))}
    </ul>
  );
}
