
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "calendar_events": {
                  Row: {
                    "created_at": string,"date": string,"household_id": string,"id": string,"kind": Database["public"]['Enums']["event_kind"],"label": string,"member_id": string | null,"portions": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"household_id": string,"id"?: string,"kind": Database["public"]['Enums']["event_kind"],"label"?: string,"member_id"?: string | null,"portions"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"household_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["event_kind"],"label"?: string,"member_id"?: string | null,"portions"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_events_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_member_id_household_id_fkey"
      columns: ["member_id","household_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id","household_id"]
    }
                  ]
                },"dietary_rules": {
                  Row: {
                    "created_at": string,"household_id": string,"id": string,"ingredient_id": string | null,"is_hard": boolean,"kind": Database["public"]['Enums']["rule_kind"],"label": string,"member_id": string | null,"tag": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id": string,"id"?: string,"ingredient_id"?: string | null,"is_hard": boolean,"kind": Database["public"]['Enums']["rule_kind"],"label": string,"member_id"?: string | null,"tag"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string,"id"?: string,"ingredient_id"?: string | null,"is_hard"?: boolean,"kind"?: Database["public"]['Enums']["rule_kind"],"label"?: string,"member_id"?: string | null,"tag"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "dietary_rules_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dietary_rules_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dietary_rules_member_id_household_id_fkey"
      columns: ["member_id","household_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id","household_id"]
    }
                  ]
                },"dinner_settings": {
                  Row: {
                    "household_id": string,"max_minutes": number | null,"mode": Database["public"]['Enums']["dinner_mode"],"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "household_id": string,"max_minutes"?: number | null,"mode": Database["public"]['Enums']["dinner_mode"],"weekday": number
                  }
                  Update: {
                    "household_id"?: string,"max_minutes"?: number | null,"mode"?: Database["public"]['Enums']["dinner_mode"],"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "dinner_settings_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"household_recipes": {
                  Row: {
                    "household_id": string,"in_rotation": boolean,"not_again": boolean,"recipe_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "household_id": string,"in_rotation"?: boolean,"not_again"?: boolean,"recipe_id": string,"updated_at"?: string
                  }
                  Update: {
                    "household_id"?: string,"in_rotation"?: boolean,"not_again"?: boolean,"recipe_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_recipes_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "household_recipes_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"household_users": {
                  Row: {
                    "created_at": string,"household_id": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id": string,"role"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_users_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"households": {
                  Row: {
                    "created_at": string,"cuisines": (string)[],"equipment": (string)[],"id": string,"name": string,"plan_inputs_version": number,"setup_completed_at": string | null,"shop_day": number,"stores": (string)[],"weekend_prep": boolean,"weekly_budget": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"cuisines"?: (string)[],"equipment"?: (string)[],"id"?: string,"name": string,"plan_inputs_version"?: number,"setup_completed_at"?: string | null,"shop_day"?: number,"stores"?: (string)[],"weekend_prep"?: boolean,"weekly_budget"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"cuisines"?: (string)[],"equipment"?: (string)[],"id"?: string,"name"?: string,"plan_inputs_version"?: number,"setup_completed_at"?: string | null,"shop_day"?: number,"stores"?: (string)[],"weekend_prep"?: boolean,"weekly_budget"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"ingredients": {
                  Row: {
                    "aisle": string,"allergen_tags": (string)[],"diet_tags": (string)[],"id": string,"is_staple": boolean,"name": string,"pack_label": string,"pack_size": number,"store": string,"unit": string,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "aisle": string,"allergen_tags"?: (string)[],"diet_tags"?: (string)[],"id": string,"is_staple"?: boolean,"name": string,"pack_label": string,"pack_size": number,"store": string,"unit": string,"unit_cost": number
                  }
                  Update: {
                    "aisle"?: string,"allergen_tags"?: (string)[],"diet_tags"?: (string)[],"id"?: string,"is_staple"?: boolean,"name"?: string,"pack_label"?: string,"pack_size"?: number,"store"?: string,"unit"?: string,"unit_cost"?: number
                  }
                  Relationships: [
                    
                  ]
                },"meal_ratings": {
                  Row: {
                    "household_id": string,"id": string,"member_id": string,"note": string,"planned_meal_id": string,"score": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "household_id": string,"id"?: string,"member_id": string,"note"?: string,"planned_meal_id": string,"score": number,"updated_at"?: string
                  }
                  Update: {
                    "household_id"?: string,"id"?: string,"member_id"?: string,"note"?: string,"planned_meal_id"?: string,"score"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_ratings_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_ratings_member_id_household_id_fkey"
      columns: ["member_id","household_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id","household_id"]
    },{
      foreignKeyName: "meal_ratings_planned_meal_id_household_id_fkey"
      columns: ["planned_meal_id","household_id"]
isOneToOne: false
      referencedRelation: "planned_meals"
      referencedColumns: ["id","household_id"]
    }
                  ]
                },"members": {
                  Row: {
                    "birth_year": number | null,"created_at": string,"household_id": string,"id": string,"kids_version": boolean,"name": string,"portion_factor": number,"usually_cooks": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_year"?: number | null,"created_at"?: string,"household_id": string,"id"?: string,"kids_version"?: boolean,"name": string,"portion_factor"?: number,"usually_cooks"?: boolean
                  }
                  Update: {
                    "birth_year"?: number | null,"created_at"?: string,"household_id"?: string,"id"?: string,"kids_version"?: boolean,"name"?: string,"portion_factor"?: number,"usually_cooks"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "members_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"pantry_items": {
                  Row: {
                    "created_at": string,"expires_on": string | null,"household_id": string,"id": string,"ingredient_id": string,"qty": number,"unit": string,"use_first": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_on"?: string | null,"household_id": string,"id"?: string,"ingredient_id": string,"qty": number,"unit": string,"use_first"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"expires_on"?: string | null,"household_id"?: string,"id"?: string,"ingredient_id"?: string,"qty"?: number,"unit"?: string,"use_first"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "pantry_items_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pantry_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    }
                  ]
                },"planned_meals": {
                  Row: {
                    "cook_member_id": string | null,"date": string,"household_id": string,"id": string,"kind": Database["public"]['Enums']["meal_kind"],"leftover_of": string | null,"locked": boolean,"message": string | null,"plan_id": string,"rating_note": string,"recipe_id": string | null,"score_reasons": NonNullable<Json>,"servings": number,"slot": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cook_member_id"?: string | null,"date": string,"household_id": string,"id"?: string,"kind": Database["public"]['Enums']["meal_kind"],"leftover_of"?: string | null,"locked"?: boolean,"message"?: string | null,"plan_id": string,"rating_note"?: string,"recipe_id"?: string | null,"score_reasons"?: NonNullable<Json>,"servings": number,"slot"?: string
                  }
                  Update: {
                    "cook_member_id"?: string | null,"date"?: string,"household_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["meal_kind"],"leftover_of"?: string | null,"locked"?: boolean,"message"?: string | null,"plan_id"?: string,"rating_note"?: string,"recipe_id"?: string | null,"score_reasons"?: NonNullable<Json>,"servings"?: number,"slot"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "planned_meals_cook_member_id_household_id_fkey"
      columns: ["cook_member_id","household_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id","household_id"]
    },{
      foreignKeyName: "planned_meals_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "planned_meals_leftover_of_fkey"
      columns: ["leftover_of"]
isOneToOne: false
      referencedRelation: "planned_meals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "planned_meals_plan_id_household_id_fkey"
      columns: ["plan_id","household_id"]
isOneToOne: false
      referencedRelation: "weekly_plans"
      referencedColumns: ["id","household_id"]
    },{
      foreignKeyName: "planned_meals_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"prep_tasks": {
                  Row: {
                    "description": string,"done": boolean,"due_at": string,"household_id": string,"id": string,"plan_id": string,"planned_meal_id": string,"timing": Database["public"]['Enums']["prep_timing"]
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"done"?: boolean,"due_at": string,"household_id": string,"id"?: string,"plan_id": string,"planned_meal_id": string,"timing": Database["public"]['Enums']["prep_timing"]
                  }
                  Update: {
                    "description"?: string,"done"?: boolean,"due_at"?: string,"household_id"?: string,"id"?: string,"plan_id"?: string,"planned_meal_id"?: string,"timing"?: Database["public"]['Enums']["prep_timing"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "prep_tasks_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prep_tasks_plan_id_household_id_fkey"
      columns: ["plan_id","household_id"]
isOneToOne: false
      referencedRelation: "weekly_plans"
      referencedColumns: ["id","household_id"]
    },{
      foreignKeyName: "prep_tasks_planned_meal_id_household_id_fkey"
      columns: ["planned_meal_id","household_id"]
isOneToOne: false
      referencedRelation: "planned_meals"
      referencedColumns: ["id","household_id"]
    }
                  ]
                },"recipe_ingredients": {
                  Row: {
                    "display": string,"id": string,"ingredient_id": string,"position": number,"qty": number | null,"recipe_id": string,"role": Database["public"]['Enums']["ingredient_role"],"unit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "display": string,"id"?: string,"ingredient_id": string,"position"?: number,"qty"?: number | null,"recipe_id": string,"role"?: Database["public"]['Enums']["ingredient_role"],"unit"?: string | null
                  }
                  Update: {
                    "display"?: string,"id"?: string,"ingredient_id"?: string,"position"?: number,"qty"?: number | null,"recipe_id"?: string,"role"?: Database["public"]['Enums']["ingredient_role"],"unit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_ingredients_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "cook_min": number,"copied_from": string | null,"cost": number,"created_at": string,"cuisine": string,"equipment": (string)[],"id": string,"main_protein": string,"meal_type": Database["public"]['Enums']["meal_type"],"method": string,"owner_household_id": string | null,"prep_min": number,"prep_steps": NonNullable<Json>,"servings": number,"source": Database["public"]['Enums']["recipe_source"],"source_url": string | null,"tags": (string)[],"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cook_min": number,"copied_from"?: string | null,"cost"?: number,"created_at"?: string,"cuisine": string,"equipment"?: (string)[],"id"?: string,"main_protein": string,"meal_type"?: Database["public"]['Enums']["meal_type"],"method"?: string,"owner_household_id"?: string | null,"prep_min": number,"prep_steps"?: NonNullable<Json>,"servings": number,"source": Database["public"]['Enums']["recipe_source"],"source_url"?: string | null,"tags"?: (string)[],"title": string
                  }
                  Update: {
                    "cook_min"?: number,"copied_from"?: string | null,"cost"?: number,"created_at"?: string,"cuisine"?: string,"equipment"?: (string)[],"id"?: string,"main_protein"?: string,"meal_type"?: Database["public"]['Enums']["meal_type"],"method"?: string,"owner_household_id"?: string | null,"prep_min"?: number,"prep_steps"?: NonNullable<Json>,"servings"?: number,"source"?: Database["public"]['Enums']["recipe_source"],"source_url"?: string | null,"tags"?: (string)[],"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_copied_from_fkey"
      columns: ["copied_from"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_owner_household_id_fkey"
      columns: ["owner_household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "created_at": string,"household_id": string,"id": string,"month": string,"summary": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id": string,"id"?: string,"month": string,"summary"?: NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string,"id"?: string,"month"?: string,"summary"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_items": {
                  Row: {
                    "added_back": boolean,"aisle": string,"bought": boolean,"for_dates": (string)[],"household_id": string,"id": string,"ingredient_id": string,"needed_qty": number,"packs": number,"plan_id": string,"qty": number,"state": Database["public"]['Enums']["shopping_state"],"store": string,"unit": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_back"?: boolean,"aisle": string,"bought"?: boolean,"for_dates"?: (string)[],"household_id": string,"id"?: string,"ingredient_id": string,"needed_qty": number,"packs": number,"plan_id": string,"qty": number,"state"?: Database["public"]['Enums']["shopping_state"],"store": string,"unit": string
                  }
                  Update: {
                    "added_back"?: boolean,"aisle"?: string,"bought"?: boolean,"for_dates"?: (string)[],"household_id"?: string,"id"?: string,"ingredient_id"?: string,"needed_qty"?: number,"packs"?: number,"plan_id"?: string,"qty"?: number,"state"?: Database["public"]['Enums']["shopping_state"],"store"?: string,"unit"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_items_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_plan_id_household_id_fkey"
      columns: ["plan_id","household_id"]
isOneToOne: false
      referencedRelation: "weekly_plans"
      referencedColumns: ["id","household_id"]
    }
                  ]
                },"weekly_plans": {
                  Row: {
                    "budget_override": number | null,"built_at": string | null,"created_at": string,"est_cost": number,"household_id": string,"id": string,"locked_at": string | null,"requests": string,"status": Database["public"]['Enums']["plan_status"],"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_override"?: number | null,"built_at"?: string | null,"created_at"?: string,"est_cost"?: number,"household_id": string,"id"?: string,"locked_at"?: string | null,"requests"?: string,"status"?: Database["public"]['Enums']["plan_status"],"week_start": string
                  }
                  Update: {
                    "budget_override"?: number | null,"built_at"?: string | null,"created_at"?: string,"est_cost"?: number,"household_id"?: string,"id"?: string,"locked_at"?: string | null,"requests"?: string,"status"?: Database["public"]['Enums']["plan_status"],"week_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "weekly_plans_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "copy_recipe":
{ Args: { "source_recipe": string,"target_household": string }; Returns: string
                           },
"ensure_household":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"lock_plan":
{ Args: { "expected_version": number,"target_plan": string }; Returns: boolean
                           },
"save_check_in_state":
{ Args: { "away": Json,"first_ids": (string)[],"target_household": string,"week_start": string }; Returns: undefined
                           }
          }
          Enums: {
            "dinner_mode": "cook"|"leftovers","event_kind": "away"|"guest"|"note","ingredient_role": "primary"|"alternative","meal_kind": "cook"|"leftovers"|"unfilled","meal_type": "dinner"|"breakfast"|"school_lunch","plan_status": "draft"|"locked","prep_timing": "weekend"|"night_before","recipe_source": "notion"|"added"|"family","rule_kind": "allergy"|"medical"|"religious"|"dislike","shopping_state": "needed"|"in_pantry"|"staple"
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
  "public": {
          Enums: {
            "dinner_mode": ["cook", "leftovers"],"event_kind": ["away", "guest", "note"],"ingredient_role": ["primary", "alternative"],"meal_kind": ["cook", "leftovers", "unfilled"],"meal_type": ["dinner", "breakfast", "school_lunch"],"plan_status": ["draft", "locked"],"prep_timing": ["weekend", "night_before"],"recipe_source": ["notion", "added", "family"],"rule_kind": ["allergy", "medical", "religious", "dislike"],"shopping_state": ["needed", "in_pantry", "staple"]
          }
        }
} as const
