-- Make chat message retries idempotent without rewriting existing message history.
ALTER TABLE direct_messages
  ADD COLUMN IF NOT EXISTS client_message_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS direct_messages_client_message_id_unique
  ON direct_messages(conversation_id, sender_id, client_message_id)
  WHERE client_message_id IS NOT NULL;
