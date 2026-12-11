
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_budget": {
                  Row: {
                    "id": boolean,"monthly_cap_pence": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"monthly_cap_pence"?: number,"updated_at"?: string
                  }
                  Update: {
                    "id"?: boolean,"monthly_cap_pence"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_spend": {
                  Row: {
                    "at": string,"id": number,"input_tokens": number,"job": string,"model": string,"output_tokens": number,"pence": number
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"id"?: never,"input_tokens": number,"job": string,"model": string,"output_tokens": number,"pence": number
                  }
                  Update: {
                    "at"?: string,"id"?: never,"input_tokens"?: number,"job"?: string,"model"?: string,"output_tokens"?: number,"pence"?: number
                  }
                  Relationships: [
                    
                  ]
                },"api_events": {
                  Row: {
                    "event_id": string,"external_id": string,"key_id": string | null,"mandir_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"external_id": string,"key_id"?: string | null,"mandir_id": string,"updated_at"?: string
                  }
                  Update: {
                    "event_id"?: string,"external_id"?: string,"key_id"?: string | null,"mandir_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "api_events_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "api_events_key_id_fkey"
      columns: ["key_id"]
isOneToOne: false
      referencedRelation: "mandir_api_keys"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "api_events_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"autopilot_actions": {
                  Row: {
                    "at": string,"event_id": string | null,"id": number,"kind": string,"mandir_id": string,"title": string,"undone_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"event_id"?: string | null,"id"?: never,"kind": string,"mandir_id": string,"title": string,"undone_at"?: string | null
                  }
                  Update: {
                    "at"?: string,"event_id"?: string | null,"id"?: never,"kind"?: string,"mandir_id"?: string,"title"?: string,"undone_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "autopilot_actions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "autopilot_actions_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"committee_emails_sent": {
                  Row: {
                    "mandir_id": string,"month": string,"recipients": number,"sent_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "mandir_id": string,"month": string,"recipients": number,"sent_at"?: string
                  }
                  Update: {
                    "mandir_id"?: string,"month"?: string,"recipients"?: number,"sent_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "committee_emails_sent_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_counts": {
                  Row: {
                    "count": number,"day": string,"metric": string,"path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"day"?: string,"metric": string,"path": string
                  }
                  Update: {
                    "count"?: number,"day"?: string,"metric"?: string,"path"?: string
                  }
                  Relationships: [
                    
                  ]
                },"digest_subscribers": {
                  Row: {
                    "confirm_hash": string,"confirmed_at": string | null,"created_at": string,"email": string,"id": string,"last_sent_at": string | null,"region": string | null,"unsubscribe_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "confirm_hash": string,"confirmed_at"?: string | null,"created_at"?: string,"email": string,"id"?: string,"last_sent_at"?: string | null,"region"?: string | null,"unsubscribe_hash": string
                  }
                  Update: {
                    "confirm_hash"?: string,"confirmed_at"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"last_sent_at"?: string | null,"region"?: string | null,"unsubscribe_hash"?: string
                  }
                  Relationships: [
                    
                  ]
                },"distinct_events": {
                  Row: {
                    "decided_at": string,"decided_by": string | null,"first_id": string,"second_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "decided_at"?: string,"decided_by"?: string | null,"first_id": string,"second_id": string
                  }
                  Update: {
                    "decided_at"?: string,"decided_by"?: string | null,"first_id"?: string,"second_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "distinct_events_first_id_fkey"
      columns: ["first_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distinct_events_second_id_fkey"
      columns: ["second_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_claims": {
                  Row: {
                    "auto_published_at": string | null,"confidence": number,"confirmed_by": string | null,"created_at": string,"event_id": string | null,"id": string,"mandir_id": string,"note": string | null,"proposed": NonNullable<Json>,"read": Json | null,"reviewed_at": string | null,"reviewed_by": string | null,"source_id": string | null,"status": string,"wait_reasons": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_published_at"?: string | null,"confidence"?: number,"confirmed_by"?: string | null,"created_at"?: string,"event_id"?: string | null,"id"?: string,"mandir_id": string,"note"?: string | null,"proposed": NonNullable<Json>,"read"?: Json | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"source_id"?: string | null,"status"?: string,"wait_reasons"?: (string)[]
                  }
                  Update: {
                    "auto_published_at"?: string | null,"confidence"?: number,"confirmed_by"?: string | null,"created_at"?: string,"event_id"?: string | null,"id"?: string,"mandir_id"?: string,"note"?: string | null,"proposed"?: NonNullable<Json>,"read"?: Json | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"source_id"?: string | null,"status"?: string,"wait_reasons"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_claims_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_claims_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_claims_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    }
                  ]
                },"event_corrections": {
                  Row: {
                    "added": (string)[],"at": string,"changed": (string)[],"event_id": string,"id": number,"mandir_id": string,"origin": string,"outcome": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added"?: (string)[],"at"?: string,"changed"?: (string)[],"event_id": string,"id"?: never,"mandir_id": string,"origin": string,"outcome"?: string | null
                  }
                  Update: {
                    "added"?: (string)[],"at"?: string,"changed"?: (string)[],"event_id"?: string,"id"?: never,"mandir_id"?: string,"origin"?: string,"outcome"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_corrections_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_corrections_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"event_occurrences": {
                  Row: {
                    "cancelled": boolean,"ends_at": string | null,"event_id": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled"?: boolean,"ends_at"?: string | null,"event_id": string,"starts_at": string
                  }
                  Update: {
                    "cancelled"?: boolean,"ends_at"?: string | null,"event_id"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_occurrences_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "all_day": boolean,"confirmed_at": string | null,"confirmed_by": string | null,"cost_note": string | null,"created_at": string,"created_by": string | null,"ends_at": string | null,"festival_date_id": string | null,"id": string,"kind": string,"languages": (string)[],"link": string | null,"location_note": string | null,"mandir_id": string,"origin": string | null,"recurrence": string | null,"seva_open": boolean,"starts_at": string,"status": string,"summary": string | null,"summary_gu": string | null,"tickets_needed": boolean,"tickets_url": string | null,"timezone": string,"title": string,"title_gu": string | null,"updated_at": string,"venue_name": string | null,"venue_postcode": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"cost_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"festival_date_id"?: string | null,"id"?: string,"kind"?: string,"languages"?: (string)[],"link"?: string | null,"location_note"?: string | null,"mandir_id": string,"origin"?: string | null,"recurrence"?: string | null,"seva_open"?: boolean,"starts_at": string,"status"?: string,"summary"?: string | null,"summary_gu"?: string | null,"tickets_needed"?: boolean,"tickets_url"?: string | null,"timezone"?: string,"title": string,"title_gu"?: string | null,"updated_at"?: string,"venue_name"?: string | null,"venue_postcode"?: string | null
                  }
                  Update: {
                    "all_day"?: boolean,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"cost_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"festival_date_id"?: string | null,"id"?: string,"kind"?: string,"languages"?: (string)[],"link"?: string | null,"location_note"?: string | null,"mandir_id"?: string,"origin"?: string | null,"recurrence"?: string | null,"seva_open"?: boolean,"starts_at"?: string,"status"?: string,"summary"?: string | null,"summary_gu"?: string | null,"tickets_needed"?: boolean,"tickets_url"?: string | null,"timezone"?: string,"title"?: string,"title_gu"?: string | null,"updated_at"?: string,"venue_name"?: string | null,"venue_postcode"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_festival_date_id_fkey"
      columns: ["festival_date_id"]
isOneToOne: false
      referencedRelation: "festival_dates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"family_saved": {
                  Row: {
                    "consented_at": string,"following": (string)[],"plan": NonNullable<Json>,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consented_at": string,"following"?: (string)[],"plan"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "consented_at"?: string,"following"?: (string)[],"plan"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"festival_dates": {
                  Row: {
                    "calendar": Database["public"]['Enums']["calendar_tradition"] | null,"created_at": string,"ends_on": string,"festival_id": string,"id": string,"source": string | null,"starts_on": string,"verified": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "calendar"?: Database["public"]['Enums']["calendar_tradition"] | null,"created_at"?: string,"ends_on": string,"festival_id": string,"id"?: string,"source"?: string | null,"starts_on": string,"verified"?: boolean
                  }
                  Update: {
                    "calendar"?: Database["public"]['Enums']["calendar_tradition"] | null,"created_at"?: string,"ends_on"?: string,"festival_id"?: string,"id"?: string,"source"?: string | null,"starts_on"?: string,"verified"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "festival_dates_festival_id_fkey"
      columns: ["festival_id"]
isOneToOne: false
      referencedRelation: "festivals"
      referencedColumns: ["id"]
    }
                  ]
                },"festivals": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"slug": string,"summary": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"slug": string,"summary"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"slug"?: string,"summary"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"inbound_emails": {
                  Row: {
                    "email_id": string,"events": number,"mandir_id": string | null,"outcome": string,"received_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "email_id": string,"events"?: number,"mandir_id"?: string | null,"outcome"?: string,"received_at"?: string
                  }
                  Update: {
                    "email_id"?: string,"events"?: number,"mandir_id"?: string | null,"outcome"?: string,"received_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inbound_emails_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"job_runs": {
                  Row: {
                    "id": number,"job": string,"ran_at": string,"summary": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"job": string,"ran_at"?: string,"summary"?: NonNullable<Json>
                  }
                  Update: {
                    "id"?: never,"job"?: string,"ran_at"?: string,"summary"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"mandir_admins": {
                  Row: {
                    "added_at": string,"added_by": string | null,"consented_at": string | null,"mandir_id": string,"monthly_email": boolean,"seva_email": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"added_by"?: string | null,"consented_at"?: string | null,"mandir_id": string,"monthly_email"?: boolean,"seva_email"?: boolean,"user_id": string
                  }
                  Update: {
                    "added_at"?: string,"added_by"?: string | null,"consented_at"?: string | null,"mandir_id"?: string,"monthly_email"?: boolean,"seva_email"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mandir_admins_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"mandir_api_keys": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"key_hash": string,"label": string,"last_used_at": string | null,"mandir_id": string,"prefix": string,"revoked_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"key_hash": string,"label": string,"last_used_at"?: string | null,"mandir_id": string,"prefix": string,"revoked_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"key_hash"?: string,"label"?: string,"last_used_at"?: string | null,"mandir_id"?: string,"prefix"?: string,"revoked_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "mandir_api_keys_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"mandir_calendars": {
                  Row: {
                    "added_at": string,"failing_since": string | null,"last_added": number | null,"last_found": number | null,"last_outcome": string | null,"last_read_at": string | null,"mandir_id": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"failing_since"?: string | null,"last_added"?: number | null,"last_found"?: number | null,"last_outcome"?: string | null,"last_read_at"?: string | null,"mandir_id": string,"url": string
                  }
                  Update: {
                    "added_at"?: string,"failing_since"?: string | null,"last_added"?: number | null,"last_found"?: number | null,"last_outcome"?: string | null,"last_read_at"?: string | null,"mandir_id"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mandir_calendars_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: true
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"mandir_claims": {
                  Row: {
                    "consented_at": string | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"mandir_id": string,"message": string | null,"role_at_mandir": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consented_at"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"mandir_id": string,"message"?: string | null,"role_at_mandir": string,"status"?: string,"user_id"?: string
                  }
                  Update: {
                    "consented_at"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"mandir_id"?: string,"message"?: string | null,"role_at_mandir"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mandir_claims_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"mandir_contacts": {
                  Row: {
                    "email": string | null,"mandir_id": string,"notes": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "email"?: string | null,"mandir_id": string,"notes"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "email"?: string | null,"mandir_id"?: string,"notes"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mandir_contacts_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: true
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"mandir_invites": {
                  Row: {
                    "created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"mandir_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"mandir_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"mandir_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mandir_invites_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"mandir_notices": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"mandir_id": string,"until_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"mandir_id": string,"until_on": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"mandir_id"?: string,"until_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mandir_notices_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"mandirs": {
                  Row: {
                    "aarti_times": Json | null,"calendar": Database["public"]['Enums']["calendar_tradition"] | null,"charity_number": string | null,"created_at": string,"donate_url": string | null,"facilities": (string)[],"getting_there": string | null,"id": string,"latitude": number | null,"live_url": string | null,"longitude": number | null,"name": string,"opening_hours": Json | null,"phone": string | null,"photo_path": string | null,"postcode": string | null,"region": string,"request_types": (string)[],"slug": string,"status": string,"times_checked_at": string | null,"times_from": string | null,"times_hash": string | null,"times_url": string | null,"town": string,"tradition": string | null,"updated_at": string,"visiting_note": string | null,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "aarti_times"?: Json | null,"calendar"?: Database["public"]['Enums']["calendar_tradition"] | null,"charity_number"?: string | null,"created_at"?: string,"donate_url"?: string | null,"facilities"?: (string)[],"getting_there"?: string | null,"id"?: string,"latitude"?: number | null,"live_url"?: string | null,"longitude"?: number | null,"name": string,"opening_hours"?: Json | null,"phone"?: string | null,"photo_path"?: string | null,"postcode"?: string | null,"region": string,"request_types"?: (string)[],"slug": string,"status"?: string,"times_checked_at"?: string | null,"times_from"?: string | null,"times_hash"?: string | null,"times_url"?: string | null,"town": string,"tradition"?: string | null,"updated_at"?: string,"visiting_note"?: string | null,"website"?: string | null
                  }
                  Update: {
                    "aarti_times"?: Json | null,"calendar"?: Database["public"]['Enums']["calendar_tradition"] | null,"charity_number"?: string | null,"created_at"?: string,"donate_url"?: string | null,"facilities"?: (string)[],"getting_there"?: string | null,"id"?: string,"latitude"?: number | null,"live_url"?: string | null,"longitude"?: number | null,"name"?: string,"opening_hours"?: Json | null,"phone"?: string | null,"photo_path"?: string | null,"postcode"?: string | null,"region"?: string,"request_types"?: (string)[],"slug"?: string,"status"?: string,"times_checked_at"?: string | null,"times_from"?: string | null,"times_hash"?: string | null,"times_url"?: string | null,"town"?: string,"tradition"?: string | null,"updated_at"?: string,"visiting_note"?: string | null,"website"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"last_digest_at": string,"mandirs": (string)[],"p256dh": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"last_digest_at"?: string,"mandirs"?: (string)[],"p256dh": string,"updated_at"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"last_digest_at"?: string,"mandirs"?: (string)[],"p256dh"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"seva_roles": {
                  Row: {
                    "created_at": string,"description": string | null,"event_id": string | null,"full_emailed_at": string | null,"id": string,"mandir_id": string,"name": string,"needs_dbs": boolean,"open": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"event_id"?: string | null,"full_emailed_at"?: string | null,"id"?: string,"mandir_id": string,"name": string,"needs_dbs"?: boolean,"open"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"event_id"?: string | null,"full_emailed_at"?: string | null,"id"?: string,"mandir_id"?: string,"name"?: string,"needs_dbs"?: boolean,"open"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "seva_roles_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "seva_roles_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"seva_roundups_sent": {
                  Row: {
                    "mandir_id": string,"places": number,"recipients": number,"sent_at": string,"through": string
                  }
                  ComputedFields: never
                  Insert: {
                    "mandir_id": string,"places": number,"recipients": number,"sent_at"?: string,"through": string
                  }
                  Update: {
                    "mandir_id"?: string,"places"?: number,"recipients"?: number,"sent_at"?: string,"through"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seva_roundups_sent_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"seva_shifts": {
                  Row: {
                    "created_at": string,"ends_at": string,"filled_offline": number,"id": string,"needed": number,"role_id": string,"starts_at": string,"taken_online": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at": string,"filled_offline"?: number,"id"?: string,"needed": number,"role_id": string,"starts_at": string,"taken_online"?: number
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string,"filled_offline"?: number,"id"?: string,"needed"?: number,"role_id"?: string,"starts_at"?: string,"taken_online"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "seva_shifts_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "seva_roles"
      referencedColumns: ["id"]
    }
                  ]
                },"seva_slots": {
                  Row: {
                    "created_at": string,"id": string,"shift_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"shift_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"shift_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seva_slots_shift_id_fkey"
      columns: ["shift_id"]
isOneToOne: false
      referencedRelation: "seva_shifts"
      referencedColumns: ["id"]
    }
                  ]
                },"site_requests": {
                  Row: {
                    "created_at": string,"details": string,"done_at": string | null,"id": number,"kind": string,"page": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details": string,"done_at"?: string | null,"id"?: never,"kind": string,"page": string
                  }
                  Update: {
                    "created_at"?: string,"details"?: string,"done_at"?: string | null,"id"?: never,"kind"?: string,"page"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sources": {
                  Row: {
                    "created_at": string,"failing_since": string | null,"id": string,"kind": string,"label": string | null,"last_checked_at": string | null,"last_documents": Json | null,"last_found": number | null,"last_notes": string | null,"last_outcome": string | null,"mandir_id": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"failing_since"?: string | null,"id"?: string,"kind": string,"label"?: string | null,"last_checked_at"?: string | null,"last_documents"?: Json | null,"last_found"?: number | null,"last_notes"?: string | null,"last_outcome"?: string | null,"mandir_id": string,"url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"failing_since"?: string | null,"id"?: string,"kind"?: string,"label"?: string | null,"last_checked_at"?: string | null,"last_documents"?: Json | null,"last_found"?: number | null,"last_notes"?: string | null,"last_outcome"?: string | null,"mandir_id"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sources_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"toran_admins": {
                  Row: {
                    "added_at": string,"note": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"note"?: string | null,"user_id": string
                  }
                  Update: {
                    "added_at"?: string,"note"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"translation_checks": {
                  Row: {
                    "checked_at": string,"english": string,"key": string,"locale": string,"translation": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_at"?: string,"english": string,"key": string,"locale": string,"translation": string
                  }
                  Update: {
                    "checked_at"?: string,"english"?: string,"key"?: string,"locale"?: string,"translation"?: string
                  }
                  Relationships: [
                    
                  ]
                },"website_changes": {
                  Row: {
                    "changed_at": string | null,"id": number,"kind": string,"mandir_id": string,"seen_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string | null,"id"?: never,"kind": string,"mandir_id": string,"seen_at"?: string
                  }
                  Update: {
                    "changed_at"?: string | null,"id"?: never,"kind"?: string,"mandir_id"?: string,"seen_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "website_changes_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"website_connections": {
                  Row: {
                    "auto_publish": boolean,"auto_publish_chosen": boolean,"auto_publish_earned_at": string | null,"connected_at": string,"connected_by": string | null,"failing_since": string | null,"help_asked_at": string | null,"last_cancelled": number | null,"last_checked_at": string | null,"last_found": number | null,"last_outcome": string | null,"last_posters": number | null,"last_published": number | null,"last_queued": number | null,"last_suspicious_at": string | null,"last_updated": number | null,"linked_by_toran": boolean,"mandir_id": string,"read_posters": boolean,"trust_streak": number,"website": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_publish"?: boolean,"auto_publish_chosen"?: boolean,"auto_publish_earned_at"?: string | null,"connected_at"?: string,"connected_by"?: string | null,"failing_since"?: string | null,"help_asked_at"?: string | null,"last_cancelled"?: number | null,"last_checked_at"?: string | null,"last_found"?: number | null,"last_outcome"?: string | null,"last_posters"?: number | null,"last_published"?: number | null,"last_queued"?: number | null,"last_suspicious_at"?: string | null,"last_updated"?: number | null,"linked_by_toran"?: boolean,"mandir_id": string,"read_posters"?: boolean,"trust_streak"?: number,"website": string
                  }
                  Update: {
                    "auto_publish"?: boolean,"auto_publish_chosen"?: boolean,"auto_publish_earned_at"?: string | null,"connected_at"?: string,"connected_by"?: string | null,"failing_since"?: string | null,"help_asked_at"?: string | null,"last_cancelled"?: number | null,"last_checked_at"?: string | null,"last_found"?: number | null,"last_outcome"?: string | null,"last_posters"?: number | null,"last_published"?: number | null,"last_queued"?: number | null,"last_suspicious_at"?: string | null,"last_updated"?: number | null,"linked_by_toran"?: boolean,"mandir_id"?: string,"read_posters"?: boolean,"trust_streak"?: number,"website"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "website_connections_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: true
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"website_declines": {
                  Row: {
                    "declined_at": string,"mandir_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "declined_at"?: string,"mandir_id": string
                  }
                  Update: {
                    "declined_at"?: string,"mandir_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "website_declines_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: true
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"website_events": {
                  Row: {
                    "applied_at": string,"cancelled_by_sync": boolean,"event_id": string,"fingerprint": string,"mandir_id": string,"missing": number,"source_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_at": string,"cancelled_by_sync"?: boolean,"event_id": string,"fingerprint": string,"mandir_id": string,"missing"?: number,"source_key": string
                  }
                  Update: {
                    "applied_at"?: string,"cancelled_by_sync"?: boolean,"event_id"?: string,"fingerprint"?: string,"mandir_id"?: string,"missing"?: number,"source_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "website_events_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "website_events_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                },"website_reads": {
                  Row: {
                    "events": number,"mandir_id": string,"read_at": string,"text_hash": string | null,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "events"?: number,"mandir_id": string,"read_at"?: string,"text_hash"?: string | null,"url": string
                  }
                  Update: {
                    "events"?: number,"mandir_id"?: string,"read_at"?: string,"text_hash"?: string | null,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "website_reads_mandir_id_fkey"
      columns: ["mandir_id"]
isOneToOne: false
      referencedRelation: "mandirs"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_committee_invite":
{ Args: { "consent"?: boolean,"invite": string }; Returns: string
                           },
"can_edit_mandir_photo":
{ Args: { "object_name": string }; Returns: boolean
                           },
"committee_digests_due":
{ Args: { "for_week": string,"week_start": string }; Returns: Json
                           },
"committee_members":
{ Args: { "target": string }; Returns: {
              "added_at": string,"added_by_me": boolean,"email": string,"user_id": string
            }[]
                           },
"confirm_digest":
{ Args: { "code_hash": string }; Returns: boolean
                           },
"count_visit":
{ Args: { "page": string,"what": string }; Returns: undefined
                           },
"create_mandir_api_key":
{ Args: { "hash": string,"key_label": string,"key_prefix": string,"target": string }; Returns: string
                           },
"daily_count_summary":
{ Args: { "since": string }; Returns: Json
                           },
"decide_mandir_claim":
{ Args: { "approve": boolean,"claim": string }; Returns: undefined
                           },
"delete_my_family_account":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"drop_committee_invite":
{ Args: { "invite": string }; Returns: boolean
                           },
"drop_push_subscription":
{ Args: { "target_endpoint": string }; Returns: undefined
                           },
"edit_event":
{ Args: { "dates": (string)[],"details": Json,"target": string,"today": string }; Returns: undefined
                           },
"event_title_key":
{ Args: { "title": string }; Returns: string
                           },
"fill_event_gaps":
{ Args: { "details": Json,"target": string }; Returns: undefined
                           },
"give_back_seva_slot":
{ Args: { "slot": string }; Returns: boolean
                           },
"give_committee_consent":
{ Args: { "target": string }; Returns: boolean
                           },
"health":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"inbound_email_arrived":
{ Args: { "target": string }; Returns: boolean
                           },
"inbound_sender_mandirs":
{ Args: { "sender": string }; Returns: {
              "id": string,"name": string,"slug": string,"today": number,"town": string
            }[]
                           },
"invite_committee_member":
{ Args: { "invitee": string,"target": string }; Returns: string
                           },
"is_mandir_admin":
{ Args: { "target": string }; Returns: boolean
                           },
"is_toran_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"job_health":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"london_day":
{ Args: { "at": string }; Returns: string
                           },
"mandir_admin_list":
{ Args: { "target": string }; Returns: {
              "added_at": string,"email": string,"user_id": string
            }[]
                           },
"mandir_count_paths":
{ Args: { "base": string,"since": string }; Returns: Json
                           },
"mandir_count_summary":
{ Args: { "since": string,"target": string }; Returns: Json
                           },
"mandir_count_summary_of":
{ Args: { "base": string,"since": string }; Returns: Json
                           },
"mandir_for_api_key":
{ Args: { "hash": string }; Returns: Json
                           },
"mandir_supporters":
{ Args: { "since": string,"target": string }; Returns: Json
                           },
"mandir_supporters_of":
{ Args: { "base": string,"since": string,"target": string }; Returns: Json
                           },
"may_decide_events":
{ Args: { "a": string,"b": string }; Returns: boolean
                           },
"merge_events":
{ Args: { "keep": string,"other": string }; Returns: undefined
                           },
"my_email":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"needs_attention":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"outreach_numbers":
{ Args: { "since": string }; Returns: {
              "asks": number,"committee": number,"followers": number,"from_website": number,"has_times": boolean,"id": string,"linked": boolean,"name": string,"region": string,"slug": string,"status": string,"town": string,"upcoming": number,"views": number,"website": string
            }[]
                           },
"pending_mandir_claims":
{ Args: Record<PropertyKey, never>; Returns: {
              "claimant_email": string,"created_at": string,"id": string,"mandir_name": string,"mandir_phone": string,"mandir_slug": string,"mandir_town": string,"mandir_website": string,"message": string,"role_at_mandir": string
            }[]
                           },
"remove_committee_member":
{ Args: { "member": string,"target": string }; Returns: boolean
                           },
"remove_mandir_admin":
{ Args: { "member": string,"target": string }; Returns: undefined
                           },
"report_event":
{ Args: { "mandir_slug": string,"proposed": Json }; Returns: undefined
                           },
"request_correction":
{ Args: { "details": string,"kind": string,"page": string }; Returns: undefined
                           },
"request_recipients":
{ Args: { "target_slug": string }; Returns: {
              "email": string
            }[]
                           },
"revoke_mandir_api_key":
{ Args: { "target": string }; Returns: boolean
                           },
"run_retention":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"save_push_subscription":
{ Args: { "key_auth": string,"key_p256dh": string,"slugs": (string)[],"target_endpoint": string }; Returns: boolean
                           },
"set_committee_email":
{ Args: { "member": string,"target": string,"wanted": boolean }; Returns: boolean
                           },
"set_seva_email":
{ Args: { "member": string,"target": string,"wanted": boolean }; Returns: boolean
                           },
"seva_email_recipients":
{ Args: { "target": string }; Returns: Json
                           },
"seva_full_notice":
{ Args: { "target_shift": string }; Returns: Json
                           },
"seva_role_summary":
{ Args: { "target": string }; Returns: Json
                           },
"seva_roundups_due":
{ Args: { "until": string }; Returns: Json
                           },
"subscribe_digest":
{ Args: { "address": string,"area": string,"confirm": string,"leave": string }; Returns: undefined
                           },
"supporters_by_mandir":
{ Args: Record<PropertyKey, never>; Returns: {
              "asks": number,"followers": number,"name": string,"slug": string,"status": string,"town": string
            }[]
                           },
"take_seva_slot":
{ Args: { "target_shift": string }; Returns: string
                           },
"unsubscribe_digest":
{ Args: { "code_hash": string }; Returns: boolean
                           },
"valid_aarti_times":
{ Args: { "aartis": Json }; Returns: boolean
                           },
"valid_opening_hours":
{ Args: { "hours": Json }; Returns: boolean
                           },
"website_connections_due":
{ Args: { "max_sites": number }; Returns: Json
                           }
          }
          Enums: {
            "calendar_tradition": "gujarati"|"north_indian"|"tamil"|"bengali"|"other"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "calendar_tradition": ["gujarati", "north_indian", "tamil", "bengali", "other"]
          }
        }
} as const
