ALTER TABLE collector.project_lifecycle_events DROP CONSTRAINT project_lifecycle_events_action_check;
ALTER TABLE collector.project_lifecycle_events ADD CONSTRAINT project_lifecycle_events_action_check CHECK(action IN ('publish','pause','resume','complete','reopen','archive','restore','delete-request'));
