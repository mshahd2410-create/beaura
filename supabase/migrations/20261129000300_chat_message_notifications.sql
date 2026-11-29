-- Create an in-app notification for the other participant whenever a chat message is sent.
-- The message body is intentionally not copied into the notification preview.
-- This keeps private chat content out of the notification payload while allowing
-- the existing NotificationBell realtime subscription to surface new messages.

begin;

create or replace function public.notify_conversation_message()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_bride_id uuid;
  v_mua_id uuid;
  v_recipient_id uuid;
  v_href text;
begin
  select c.bride_id, c.mua_id
    into v_bride_id, v_mua_id
  from public.conversations c
  where c.id = new.conversation_id;

  if not found then
    return new;
  end if;

  if new.sender_id = v_bride_id then
    v_recipient_id := v_mua_id;
    v_href := '/dashboard/mua/messages/' || new.conversation_id::text;
  elsif new.sender_id = v_mua_id then
    v_recipient_id := v_bride_id;
    v_href := '/bride/messages/' || new.conversation_id::text;
  else
    -- Defensive guard: do not notify anyone for a message whose sender is
    -- not one of the conversation participants.
    return new;
  end if;

  if v_recipient_id is null then
    return new;
  end if;

  insert into public.notifications (
    user_id,
    actor_id,
    booking_id,
    type,
    title,
    message,
    href,
    is_read
  )
  values (
    v_recipient_id,
    new.sender_id,
    null,
    'new_message',
    'New message',
    'You have a new message in your Beaura chat.',
    v_href,
    false
  );

  return new;
end;
$function$;

drop trigger if exists notify_conversation_message_after_insert on public.messages;

create trigger notify_conversation_message_after_insert
after insert on public.messages
for each row
execute function public.notify_conversation_message();

revoke all on function public.notify_conversation_message() from public, anon, authenticated;

commit;
