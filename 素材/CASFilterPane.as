package widgets.CAS.controls
{
   import dcc.catalog.ExcludeTags;
   import dcc.catalog.SharedContentFilter;
   import flash.display.DisplayObject;
   import flash.display.Sprite;
   import flash.events.Event;
   import flash.geom.Point;
   import flash.geom.Rectangle;
   import gamedata.CAS.ContextMenu.CASContextMenuItem;
   import gamedata.CAS.shared.CASCatalogFilter;
   import gamedata.CAS.shared.CASConfiguration;
   import gamedata.CAS.shared.CASStateData;
   import gamedata.CAS.shared.SimInfo;
   import gamedata.GameContent;
   import gamedata.shared.OutfitType;
   import gamedata.shared.SimAgeTypes;
   import gamedata.shared.SimGenderTypes;
   import gamedata.shared.Species;
   import olympus.constants.WindowAnimation;
   import olympus.controls.GUIComponent;
   import olympus.controls.objects.MenuItem;
   import olympus.core.PopUpManager;
   import olympus.data.SelectableArrayDataFeed;
   import olympus.events.FilterEvent;
   import olympus.events.GenericEvent;
   import olympus.events.PushButtonEvent;
   import olympus.gamepad.LayoutAPI;
   import olympus.gui.buttons.Button;
   import olympus.io.CommunicationManager;
   import olympus.io.TelemetryAttribute;
   import olympus.io.TelemetryManager;
   import olympus.localization.Keys;
   import olympus.localization.LocKey;
   import olympus.utils.ImageUtils;
   import olympus.utils.LibraryUtils;
   import olympus.utils.SystemUtils;
   import olympus.utils.TuningTagsUtils;
   import widgets.CAS.FilterPane.CASFilterPaneTunables;
   import widgets.CAS.constants.MenuState;
   import widgets.CAS.data.FilterBubbleDataFeed;
   import widgets.CAS.data.FilterTagManager;
   import widgets.shared.controls.filter.FilterBubble;
   import widgets.shared.controls.filter.FilterPanel;
   
   [Embed(source="/_assets/assets.swf", symbol="symbol202")]
   public class CASFilterPane extends GUIComponent
   {
      
      public var mcFilterPanel:FilterPanel;
      
      public var btnFilterPanel:Button;
      
      public var mcFilterBubble:FilterBubble;
      
      protected var mFilterPanel3dBindLayer:Sprite = new Sprite();
      
      protected var mbBindFilterPanelToSim:Boolean = true;
      
      protected var mbBoundToSim:Boolean = false;
      
      protected var mFilterBubbleDataFeed:FilterBubbleDataFeed = new FilterBubbleDataFeed();
      
      protected var mCasDrill:Object = null;
      
      protected var mCasTagMap:Object = null;

      protected var mCasMenu:Object = null;
      
      protected var mCasCats:Object = null;
      
      protected var mOutfitTypeTags:Object = new Object();
      
      protected var mOutfitCategories:Array;
      
      protected var mCurrentOutfitType:int;
      
      protected var mGenderTypeTags:Object = new Object();
      
      protected var mGenderTagCategory:uint;
      
      protected var mClothingGenderPreference:int;
      
      protected var mCurrState:int = MenuState.NONE;
      
      protected var mCurrentSpecies:uint = 0;
      
      protected var mCurrentAge:uint = 1;
      
      protected var mFilterTagMgr:FilterTagManager;
      
      protected var mHiddenBubbleFilterTags:Array;
      
      protected var mHiddenFilterPanelCategories:Array;
      
      protected var mFilterGenusOverride:Object;
      
      protected var mPanelHeight:Number = 520;
      
      protected var mbFilterPanelDirty:Boolean = true;
      
      protected var mViewXOffset:Number;
      
      protected var mScreenXOffset:Number;
      
      protected var mScreenXMax:Number;
      
      protected var mApplyExternalFilters:Object = null;
      
      public function CASFilterPane()
      {
         super();
         this.mFilterTagMgr = new FilterTagManager();
      }
      
      public function set BindToSim(param1:Boolean) : void
      {
         this.mbBindFilterPanelToSim = param1;
      }
      
      public function set GenusOverride(param1:Object) : void
      {
         this.mFilterGenusOverride = param1;
      }
      
      override protected function ConfigUI() : void
      {
         var _loc1_:FilterPanel = null;
         var _loc4_:int = 0;
         var _loc5_:Object = null;
         var _loc6_:int = 0;
         super.ConfigUI();
         this.mPanelHeight = CASFilterPaneTunables.FILTER_PANEL_HEIGHT;
         _loc1_ = this.mcFilterPanel;
         _loc1_.SliderClass = LibraryUtils.GetLibraryClass(LibraryUtils.GUI_SCROLL_BAR);
         _loc1_.TweenInParams = WindowAnimation.PANEL_LARGE_HORIZ_IN;
         _loc1_.TweenOutParams = WindowAnimation.PANEL_OUT;
         _loc1_.TweenGrowthPoint = CASFilterPaneTunables.TWEEN_ANIM_GROWTH_POINT;
         _loc1_.width = CASFilterPaneTunables.FILTER_PANEL_WIDTH;
         _loc1_.height = this.mPanelHeight;
         _loc1_.MaximumY = LayoutAPI.StageHeight - CASFilterPaneTunables.PANEL_SCREEN_OFFSET_BOTTOM_STAGE;
         _loc1_.visible = false;
         _loc1_.addEventListener(GenericEvent.CLOSE,this.OnCloseFilterPanel,false,0,true);
         _loc1_.addEventListener(FilterEvent.CHANGE,this.OnFilterSelectionChange,false,0,true);
         _loc1_.addEventListener(FilterEvent.CLEAR_ALL,this.OnFilterSelectionClearAll,false,0,true);
         _loc1_.ScrollerAmount = CASFilterPaneTunables.FILTER_PANEL_SCROLL_SPEED;
         addChild(this.mFilterPanel3dBindLayer);
         this.mFilterPanel3dBindLayer.addEventListener(Event.REMOVED_FROM_STAGE,this.OnFilterBindRemovedFromStage,false,0,true);
         this.mFilterPanel3dBindLayer.addChild(_loc1_);
         this.mFilterPanel3dBindLayer.x = CASFilterPaneTunables.FILTER_PANEL_START_X - CASFilterPaneTunables.FILTER_PANEL_WIDTH;
         _loc1_.x = _loc1_.y = 0;
         var _loc2_:FilterBubble = this.mcFilterBubble;
         _loc2_.ExpandedBgBottomPadding = CASFilterPaneTunables.FILTER_BUBBLE_EXPANDED_BOTTOM_PADDING;
         _loc2_.DataFeed = this.mFilterBubbleDataFeed;
         _loc2_.TooltipExt.SetText(Keys.FILTER_BUTTON_TOOLTIP_OPEN);
         _loc2_.addEventListener(FilterEvent.CHANGE,this.OnFilterBubbleSelectionChange,false,0,true);
         _loc2_.addEventListener(FilterEvent.CLEAR_ALL,this.OnFilterSelectionClearAll,false,0,true);
         _loc2_.addEventListener(FilterEvent.TOGGLE_FILTERS,this.OnToggleFiltersPanel,false,0,true);
         this.btnFilterPanel.AudioExt.ElementName = "ToggleFilterPanelButton";
         this.btnFilterPanel.addEventListener(PushButtonEvent.CLICK,this.OnToggleFiltersPanel,false,0,true);
         this.btnFilterPanel.TooltipExt.SetText(Keys.FILTER_BUTTON_TOOLTIP_OPEN);
         CommunicationManager.AddMessageListener("CASPlannedOutfitTypeChanged",this.HandlePlannedOutfitTypeChanged,this);
         CommunicationManager.AddMessageListener("CASClothingGenderPreferenceChanged",this.HandleClothingGenderPreferenceChanged,this);
         CommunicationManager.AddMessageListener("StageResized",this.HandleStageResized,this);
         CommunicationManager.AddMessageListener("CASSetFilterTagToAllCategories",this.HandleSetFilterTagstoAllCategories,this);
         CommunicationManager.AddMessageListener("CASBindingSimContextMenu",this.HandleAlignToContextMenu,this);
         this.mGenderTypeTags = {};
         var _loc3_:Array = SimGenderTypes.ALL_GENDERS;
         for each(_loc4_ in _loc3_)
         {
            _loc5_ = CommunicationManager.CallGameService("GetGenderApproriateTagData",_loc4_);
            this.mGenderTypeTags[_loc4_] = new MenuItem(_loc5_.tagName,_loc5_.tagValue);
         }
         this.mGenderTagCategory = TuningTagsUtils.sGetTagCategoryForTagFunc(TuningTagsUtils.GetTagValueFromName("GenderAppropriate_Male"));
         if(CASConfiguration.IsConfigured(CASConfiguration.SHOW_BATUU_LOOKS_ONLY))
         {
            _loc6_ = CommunicationManager.CallGameService("GetOutfitAppropriateTag",OutfitType.BATUU) as int;
            this.mHiddenBubbleFilterTags = [_loc6_];
            this.mHiddenFilterPanelCategories = [TuningTagsUtils.sGetTagCategoryForTagFunc(_loc6_)];
         }
         else
         {
            this.mHiddenBubbleFilterTags = [];
            this.mHiddenFilterPanelCategories = [];
         }
         ExcludeTags.Sync(this,this.mCurrState);
      }
      
      public function OverrideFilterTitles(param1:LocKey, param2:LocKey) : void
      {
         this.mcFilterBubble.txtTitle.htmlText = param2 ? param2.toString() : Keys.FILTER_BUBBLE_NO_TAGS.toString();
         this.mcFilterPanel.txtTitle.htmlText = param1 ? param1.toString() : Keys.FILTER_PANEL_TITLE.toString();
      }
      
      public function ParentVisible(param1:Boolean) : void
      {
         if(!param1 && this.mcFilterPanel.IsVisibleOrAnimatingIn)
         {
            this.ToggleFilterPanel();
         }
      }
      
      public function Show() : void
      {
         visible = true;
      }
      
      public function Hide() : void
      {
         visible = false;
         this.HideFilter();
      }
      
      public function GetCatalogFilter() : CASCatalogFilter
      {
         var _loc3_:Object = null;
         var _loc5_:* = undefined;
         var _loc6_:Array = null;
         var _loc1_:Array = this.mFilterTagMgr.GetSelectedTags();
         var _loc2_:CASCatalogFilter = new CASCatalogFilter();
         for each(_loc3_ in _loc1_)
         {
            if(_loc3_.data is int)
            {
               _loc2_.tags.push(_loc3_.data);
            }
            else if("packId" in _loc3_.data)
            {
               _loc2_.packIds.push(uint(_loc3_.data.packId));
            }
            else if("packIds" in _loc3_.data)
            {
               _loc2_.packIds = _loc2_.packIds.concat(_loc3_.data.packIds);
            }
            else if(_loc3_.data == CASCatalogFilter.ID_UNLOCKS)
            {
               _loc2_.filterByGameplayUnlocks = true;
            }
            else if(_loc3_.data == CASCatalogFilter.ID_MTX)
            {
               _loc2_.filterPurchasedProducts = true;
            }
            else if(_loc3_.data == CASCatalogFilter.ID_MODS)
            {
               _loc2_.filterModdedContent = true;
            }
            else if(_loc3_.data == CASCatalogFilter.ID_LOCKED)
            {
               _loc2_.filterLocked = true;
            }
         }
         ExcludeTags.Route(this,_loc2_,this.mCurrState);
         if(CASConfiguration.HasProhibitedTags)
         {
            _loc6_ = CASConfiguration.GetProhibitedTags();
            _loc2_.excludeTags = _loc2_.excludeTags.concat(_loc6_);
         }
         var _loc4_:Array = [];
         _loc4_.push(CommunicationManager.CallUIService("CasGetCurrentContextData") as CASContextMenuItem);
         _loc4_.push(CommunicationManager.CallUIService("CasGetCurrentSubmenuContextData") as CASContextMenuItem);
         for each(_loc5_ in _loc4_)
         {
            if(_loc5_)
            {
               if(FilterTagManager.IsValidTag(_loc5_.tag))
               {
                  _loc2_.tags.push(_loc5_.tag);
               }
               if(FilterTagManager.IsValidTag(_loc5_.tag_exclude))
               {
                  _loc2_.excludeTags.push(_loc5_.tag_exclude);
               }
            }
         }
         var _tiniSel:Array = this.mFilterTagMgr.GetSelectedTags();
         for each(var _tiniIt:* in _tiniSel)
         {
            if(_tiniIt.data is String && String(_tiniIt.data).indexOf("TINISIMS:") == 0)
            {
               _loc2_.excludeTags.push(-2147483001 + int(String(_tiniIt.data).substr(9)));
            }
         }
         return _loc2_;
      }
      
      public function SetPosition(param1:Object) : void
      {
         var _loc2_:Number = CASFilterPaneTunables.FILTER_PANEL_CATALOG_OFFSET_X;
         var _loc3_:Number = parent.globalToLocal(new Point(0,(CASFilterPaneTunables.FILTER_PANEL_OFFSET_Y + CASFilterPaneTunables.PANEL_TOP_MARGIN + LayoutAPI.ScreenMargin.y) * SystemUtils.UIScale)).y;
         if(param1.hasOwnProperty("offsetX") && param1["offsetX"] != null)
         {
            _loc2_ = param1["offsetX"] as Number;
         }
         if(param1.hasOwnProperty("offsetY") && param1["offsetY"] != null)
         {
            _loc3_ = param1["offsetY"] as Number;
         }
         x = _loc2_;
         y = _loc3_;
      }
      
      public function SetPanelHeight(param1:Number) : void
      {
         this.mPanelHeight = param1;
      }
      
      public function ClearAll() : void
      {
         this.mCurrState = MenuState.NONE;
         this.ClearSelections();
      }
      
      public function ClearSelections() : void
      {
         var _loc2_:Object = null;
         if(this.mFilterBubbleDataFeed.length > 0)
         {
            this.mFilterBubbleDataFeed.RemoveAllItems();
         }
         var _loc1_:Array = this.mFilterTagMgr.GetSelectedTags();
         var _loc3_:Boolean = this.mFilterTagMgr.ClearSelectedTags();
         if(ExcludeTags.Reset(this,_loc3_,this.mCurrState))
         {
            if(CASConfiguration.IsConfigured(CASConfiguration.SHOW_BATUU_LOOKS_ONLY))
            {
               _loc2_ = this.mOutfitTypeTags[OutfitType.BATUU];
               if(_loc1_.indexOf(_loc2_) > -1)
               {
                  this.mFilterTagMgr.SetTagSelected(_loc2_,true);
               }
            }
            this.SendFilterChangedTelemetry();
            dispatchEvent(new GenericEvent(GenericEvent.CHANGE));
         }
      }
      
      public function Refresh(param1:int, param2:Boolean = false) : void
      {
         if(param1 == this.mCurrState && !param2)
         {
            ExcludeTags.Sync(this,this.mCurrState);
            return;
         }
         this.RefreshFilterTags();
         this.RefreshFilterBubble(param1);
         this.mbFilterPanelDirty = true;
         if(this.mcFilterPanel.visible && mbInitialized)
         {
            if(param1 != this.mCurrState)
            {
               this.ToggleFilterPanel();
            }
            else
            {
               this.RefreshFilterPanel(param1);
            }
         }
         this.mCurrState = param1;
         ExcludeTags.Sync(this,this.mCurrState);
      }
      
      protected function HideFilter() : void
      {
         if(!this.mcFilterPanel.IsVisibleOrAnimatingIn)
         {
            return;
         }
         var _loc1_:Rectangle = this.mFilterPanel3dBindLayer.getBounds(this);
         var _loc2_:Point = new Point(_loc1_.x,_loc1_.y);
         addChild(this.mFilterPanel3dBindLayer);
         this.mFilterPanel3dBindLayer.x = _loc2_.x;
         this.mFilterPanel3dBindLayer.y = _loc2_.y;
         this.mcFilterPanel.Hide();
      }
      
      protected function BindPanelToSim(param1:DisplayObject, param2:Number, param3:Number, param4:Number) : void
      {
         var _loc5_:String = CommunicationManager.CallGameService("CasGetSimSceneObjectId") as String;
         if(_loc5_)
         {
            CommunicationManager.CallGameService("BindDisplayObject",{
               "displayObject":param1,
               "objectId":_loc5_,
               "attachPoint":CASFilterPaneTunables.PANEL_ATTACH_BONE,
               "viewOffset":{"x":param2},
               "screenOffset":{"x":param3 + LayoutAPI.ScreenMargin.x},
               "lockY":true,
               "lockVisibility":true,
               "clampX":{"max":LayoutAPI.StageWidth - param4 - this.mcFilterBubble.width + this.mcFilterBubble.x}
            });
            this.mbBoundToSim = true;
         }
      }
      
      public function ToggleFilterPanel() : void
      {
         var _loc1_:FilterPanel = this.mcFilterPanel;
         this.btnFilterPanel.Selected = !_loc1_.visible;
         if(_loc1_.visible)
         {
            this.HideFilter();
            this.btnFilterPanel.TooltipExt.SetText(Keys.FILTER_BUTTON_TOOLTIP_OPEN);
            this.mcFilterBubble.TooltipExt.SetText(Keys.FILTER_BUTTON_TOOLTIP_OPEN);
         }
         else
         {
            this.ShowFilterPanel();
         }
      }
      
      public function ConsoleShowFilterPanel() : void
      {
         var _loc1_:FilterPanel = this.mcFilterPanel;
         if(!this.btnFilterPanel.Selected)
         {
            this.btnFilterPanel.Selected = true;
            this.ShowFilterPanel();
         }
      }
      
      protected function ShowFilterPanel() : void
      {
         var _loc1_:FilterPanel = this.mcFilterPanel;
         var _loc2_:Sprite = this.mFilterPanel3dBindLayer;
         if(this.mbFilterPanelDirty)
         {
            this.RefreshFilterTags();
            this.RefreshFilterPanel(this.mCurrState);
            this.mbFilterPanelDirty = false;
         }
         _loc2_.x = CASFilterPaneTunables.FILTER_PANEL_START_X - CASFilterPaneTunables.FILTER_PANEL_WIDTH;
         _loc2_.y = 0;
         _loc1_.height = this.mPanelHeight;
         PopUpManager.Show(_loc2_,this,_loc2_.x,_loc2_.y);
         if(this.mbBindFilterPanelToSim && !this.mbBoundToSim)
         {
            this.BindPanelToSim(_loc2_,this.mViewXOffset,this.mScreenXOffset,this.mScreenXMax);
         }
         _loc1_.Show();
         this.btnFilterPanel.TooltipExt.SetText(Keys.FILTER_BUTTON_TOOLTIP_CLOSE);
         this.mcFilterBubble.TooltipExt.SetText(Keys.FILTER_BUTTON_TOOLTIP_CLOSE);
         ExcludeTags.Sync(this,this.mCurrState);
      }
      
      protected function RefreshFilterBubble(param1:int) : void
      {
         var filterBubbleDataFeed:FilterBubbleDataFeed;
         var tags:Array;
         var excludeHiddenTags:Function = null;
         var menuState:int = param1;
         SharedContentFilter.BeforeCategory(this.mFilterTagMgr,menuState);
         this.mFilterTagMgr.SetTagCategory(menuState);
         filterBubbleDataFeed = this.mFilterBubbleDataFeed;
         filterBubbleDataFeed.RemoveAllItems();
         tags = this.mFilterTagMgr.GetSelectedTags();
         if(CASConfiguration.IsConfigured(CASConfiguration.SHOW_BATUU_LOOKS_ONLY))
         {
            excludeHiddenTags = function(param1:*, param2:int, param3:Array):Boolean
            {
               return mHiddenBubbleFilterTags.indexOf(param1.data) < 0;
            };
            filterBubbleDataFeed.AddItemsFromIterable(tags.filter(excludeHiddenTags));
         }
         else
         {
            filterBubbleDataFeed.AddItemsFromIterable(tags);
         }
      }
      
      protected function RefreshFilterPanel(param1:int) : void
      {
         var _loc5_:Object = null;
         var _loc6_:SimInfo = null;
         var _loc7_:Boolean = false;
         var _loc8_:Array = null;
         var _loc9_:Array = null;
         var _loc11_:SelectableArrayDataFeed = null;
         var _loc13_:MenuItem = null;
         var _loc14_:int = 0;
         var _loc15_:String = null;
         var _loc16_:Object = null;
         var _loc17_:int = 0;
         var _loc18_:Array = null;
         var _loc19_:String = null;
         var _loc20_:int = 0;
         var _loc21_:Object = null;
         var _loc22_:MenuItem = null;
         var _loc2_:FilterPanel = this.mcFilterPanel;
         _loc2_.RemoveFilterGroups();
         var _loc3_:Array = this.mFilterTagMgr.GetSelectedTags();
         var _loc4_:Object = new Object();
         for each(_loc5_ in _loc3_)
         {
            _loc4_[this.GetTagMapKey(_loc5_.data)] = _loc5_;
         }
         _loc6_ = CASStateData.GetCurrentSimInfo(true);
         _loc7_ = Species.IsPet(_loc6_.speciesType);
         this.mCurrentAge = _loc6_.age;
         switch(param1)
         {
            case MenuState.CLOTHING_FACE_MAKEUP:
            case MenuState.CLOTHING_ACCESSORIES_BODY:
            case MenuState.CLOTHING_ACCESSORIES_HEAD:
               _loc8_ = CommunicationManager.CallUIService("CasGetCurrentSubmenuStates") as Array;
               break;
            case MenuState.CLOTHING_FULLBODY:
               if(Species.IsHorse(_loc6_.speciesType))
               {
                  _loc8_ = CommunicationManager.CallUIService("CasGetCurrentSubmenuStates") as Array;
                  break;
               }
            default:
               _loc8_ = [param1];
         }
         switch(param1)
         {
            case MenuState.PROFILE_GENERIC_FULL_BREED:
            case MenuState.PROFILE_GENERIC_PELT:
            case MenuState.CLOTHING_PET_TAIL:
               _loc9_ = [];
               break;
            case MenuState.CLOTHING_FULLBODY:
               if(Species.IsHorse(_loc6_.speciesType))
               {
                  _loc9_ = [];
                  break;
               }
            default:
               _loc9_ = [this.mGenderTagCategory];
         }
         var _loc10_:Array = CommunicationManager.CallGameService("CasGetFilterTagData",{
            "menu_states":_loc8_,
            "toAdd":_loc9_,
            "toRemove":this.mHiddenFilterPanelCategories,
            "genusOverride":this.mFilterGenusOverride
         }) as Array;
         if(!CASConfiguration.IsFashionMode)
         {
            this.InsertContentFilters(_loc10_,_loc8_);
            if(MenuState.SupportsPackSelectionFilter(param1,_loc6_))
            {
               this.InsertPackFilters(_loc10_);
            }
            this.InsertUGCFilters(_loc10_);
         }
         _loc10_.push({"label":LocKey.UntranslatedString("妆容"),"tags":[]});
         var _loc12_:int = 0;
         var _casDrillIdx:int = -1;
         this.mCasMenu = {};
         this.mCasCats = {};
         this.mCasTagMap = {};
         for each(_loc16_ in _loc10_)
         {
            if(Boolean(_loc16_.casTags))
            {
               for(var _ct:String in _loc16_.casTags)
               {
                  this.mCasTagMap[_ct] = _loc16_.casTags[_ct];
               }
            }
            if(Boolean(_loc16_.casMenu))
            {
               for(var _cm:String in _loc16_.casMenu)
               {
                  this.mCasMenu[_cm] = _loc16_.casMenu[_cm];
               }
            }
            if(Boolean(_loc16_.casCats))
            {
               for(var _cc:String in _loc16_.casCats)
               {
                  this.mCasCats[_cc] = _loc16_.casCats[_cc];
               }
            }
            if(Boolean(_loc16_.casDrill) && this.mCasDrill != null && this.mCasDrill.key == _loc16_.casKey && Boolean(_loc16_.casDrill[this.mCasDrill.path]))
            {
               _loc16_.tags = _loc16_.casDrill[this.mCasDrill.path];
               _casDrillIdx = _loc12_;
            }
            _loc17_ = int(_loc16_.tags.length);
            if(_loc17_ != 0)
            {
               _loc18_ = new Array();
               _loc11_ = new SelectableArrayDataFeed();
               var _nShown:int = 0;
               var _feedIdx:int = 0;
               _loc14_ = 0;
               while(_loc14_ < _loc17_)
               {
                  _loc21_ = _loc16_.tags[_loc14_];
                  if(_loc21_ is MenuItem)
                  {
                     _loc13_ = _loc21_ as MenuItem;
                  }
                  else
                  {
                     _loc15_ = null;
                     if(_loc7_)
                     {
                        for each(_loc22_ in this.mOutfitTypeTags)
                        {
                           if(_loc22_.data == _loc21_.id)
                           {
                              _loc15_ = _loc22_.label;
                           }
                        }
                     }
                     if(!_loc15_)
                     {
                        _loc15_ = new LocKey(_loc21_.label).toString();
                     }
                     _loc13_ = new MenuItem(_loc15_,_loc21_.id);
                  }
                  var _hideSub:Boolean = false;
                  var _cmState:int = this.mCurrState;
                  var _selIt:Boolean = false;
                  if(Boolean(_loc13_.data) && Boolean(_loc4_[this.GetTagMapKey(_loc13_.data)]))
                  {
                     _loc13_.enabled = true;
                     _hideSub = false;
                     _selIt = true;
                  }
                  var _allowCats:Array = [];
                  var _states:Array = (_loc8_ != null && _loc8_.length > 0) ? _loc8_ : [param1];
                  if(param1 == MenuState.CLOTHING_ACCESSORIES_HEAD || param1 == MenuState.CLOTHING_ACCESSORIES_BODY)
                  {
                     var _pmode:int = param1 & MenuState.MenuBits_MASK_MODE;
                     var _psec:int = param1 & MenuState.MenuBits_MASK_SECTION;
                     var _keep:Array = [];
                     for each(var _s0:int in _states)
                     {
                        if((_s0 & MenuState.MenuBits_MASK_MODE) == _pmode && (_s0 & MenuState.MenuBits_MASK_SECTION) == _psec)
                        {
                           _keep.push(_s0);
                        }
                     }
                     _states = _keep.length > 0 ? _keep : [param1];
                  }
                  for each(var _st:int in _states)
                  {
                     var _cName:String = this.GetCurrentCategoryName(_st);
                     if(_cName != "__none__" && _cName != "" && _allowCats.indexOf(_cName) < 0)
                     {
                        _allowCats.push(_cName);
                     }
                  }
                  var _ccRaw:Object = this.mCasCats ? this.mCasCats[_loc13_.data] : null;
                  var _isTini:Boolean = Boolean(_loc13_.data) && String(_loc13_.data).indexOf("TINISIMS:") === 0;
                  if(_isTini)
                  {
                     var _raw:String = _ccRaw != null ? String(_ccRaw) : "";
                     var _canShow:Boolean = false;
                     if(_raw == "其他")
                     {
                        _canShow = true;
                     }
                     else if(_allowCats.length == 0)
                     {
                        _canShow = false;
                     }
                     else if(_raw.length == 0)
                     {
                        _canShow = true;
                     }
                     else
                     {
                        var _ccList:Array = _raw.split(",");
                        for each(var _cat:String in _allowCats)
                        {
                           if(_ccList.indexOf(_cat) >= 0)
                           {
                              _canShow = true;
                              break;
                           }
                        }
                     }
                     if(!_canShow)
                     {
                        if(_selIt)
                        {
                           this.mFilterTagMgr.SetTagSelected(_loc13_,false);
                           var _bi:int = this.mFilterBubbleDataFeed.GetItemIndexByFieldName("data",_loc13_.data);
                           if(_bi != -1)
                           {
                              this.mFilterBubbleDataFeed.RemoveItemAt(_bi);
                           }
                           _selIt = false;
                        }
                        _hideSub = true;
                     }
                  }
                  if(!_hideSub)
                  {
                     if(_selIt)
                     {
                        _loc18_.push(_feedIdx);
                     }
                     _loc11_.AddItem(_loc13_);
                     _nShown++;
                     _feedIdx++;
                  }
                  _loc14_++;
               }
               _loc19_ = _loc16_.label is LocKey ? (_loc16_.label as LocKey).toString() : new LocKey(_loc16_.label).toString();
               if(_nShown > 0)
               {
                  if("cellView" in _loc16_)
                  {
                     _loc2_.AddFilterGroup(_loc19_,_loc11_,_loc12_,true,_loc16_.cellView);
                  }
                  else
                  {
                     _loc2_.AddFilterGroup(_loc19_,_loc11_,_loc12_);
                  }
                  _loc20_ = int(_loc18_.length);
                  if(_loc20_ > 0)
                  {
                     _loc14_ = 0;
                     while(_loc14_ < _loc20_)
                     {
                        _loc11_.SetSelectionState(_loc18_[_loc14_],true);
                        _loc14_++;
                     }
                     _loc2_.GetFilterGroupByIndex(_loc12_).btnExpander.dispatchEvent(new PushButtonEvent(PushButtonEvent.CLICK));
                  }
                  _loc12_++;
               }
            }
         }
         if(_casDrillIdx >= 0)
         {
            try
            {
               _loc2_.GetFilterGroupByIndex(_casDrillIdx).btnExpander.dispatchEvent(new PushButtonEvent(PushButtonEvent.CLICK));
            }
            catch(_drillErr:Error)
            {
            }
         }
         _loc2_.UpdateLayout();
      }
      
      protected function GetCurrentCategoryName(param1:int) : String
      {
         var _mode:int = param1 & MenuState.MenuBits_MASK_MODE;
         var _sec:int = param1 & MenuState.MenuBits_MASK_SECTION;
         var _item:int = param1 & MenuState.MenuBits_MASK_ITEM;
         if(_mode == MenuState.MenuMode_ACCESSORIES)
         {
            if(_sec == MenuState.MenuSection_HEAD)
            {
               if(_item == MenuState.MenuItem_NONE)
               {
                  return "头部配饰";
               }
               if(_item == MenuState.MenuItem_HATS || _item == MenuState.MenuItem_HEADDECO)
               {
                  return "头饰";
               }
               if(_item == MenuState.MenuItem_GLASSES)
               {
                  return "眼镜";
               }
               if(_item == MenuState.MenuItem_PIERCINGS || _item == MenuState.MenuItem_EARRINGS)
               {
                  return "头部配饰";
               }
            }
            else if(_sec == MenuState.MenuSection_BODY)
            {
               if(_item == MenuState.MenuItem_NONE)
               {
                  return "身体配饰";
               }
               if(_item == MenuState.MenuItem_GLOVES)
               {
                  return "手套";
               }
               if(_item == MenuState.MenuItem_STOCKINGS || _item == MenuState.MenuItem_SOCKS || _item == MenuState.MenuItem_TIGHTS)
               {
                  return "袜子";
               }
               if(_item == MenuState.MenuItem_BRACELETS || _item == MenuState.MenuItem_NECKLACES || _item == MenuState.MenuItem_RINGS || _item == MenuState.MenuItem_FINGERNAIL || _item == MenuState.MenuItem_TOENAIL || _item == MenuState.MenuItem_BASE_LAYER)
               {
                  return "身体配饰";
               }
            }
            return "__none__";
         }
         if(_mode == MenuState.MenuMode_CLOTHING)
         {
            if(_sec == MenuState.MenuSection_NONE)
            {
               if(_item == MenuState.MenuItem_HAIRSTYLE)
               {
                  return "发型";
               }
               if(_item == MenuState.MenuItem_TOPS)
               {
                  return "上衣";
               }
               if(_item == MenuState.MenuItem_BOTTOMS)
               {
                  return "下装";
               }
               if(_item == MenuState.MenuItem_FULLBODY)
               {
                  return "全身服装";
               }
               if(_item == MenuState.MenuItem_SHOES)
               {
                  return "鞋子";
               }
            }
            else if(_sec == MenuState.MenuSection_FACE)
            {
               if(_item == MenuState.MenuItem_MAKEUP || _item == MenuState.MenuItem_MAKEUP_EYES || _item == MenuState.MenuItem_MAKEUP_EYELINER || _item == MenuState.MenuItem_MAKEUP_EYELASHES || _item == MenuState.MenuItem_MAKEUP_CHEEKS || _item == MenuState.MenuItem_MAKEUP_LIPS || _item == MenuState.MenuItem_MAKEUP_FACEPAINT || _item == MenuState.MenuItem_EYEBROWS)
               {
                  return "妆容";
               }
               if(_item == MenuState.MenuItem_FACIALHAIR)
               {
                  return "胡须";
               }
               if(_item == MenuState.MenuItem_EYES || _item == MenuState.MenuItem_CONTACTS)
               {
                  return "眼睛";
               }
            }
            else if(_sec == MenuState.MenuSection_HAIR)
            {
               if(_item == MenuState.MenuItem_FACIALHAIR)
               {
                  return "胡须";
               }
               return "发型";
            }
            else if(_sec == MenuState.MenuSection_HEAD)
            {
               if(_item == MenuState.MenuItem_HORN)
               {
                  return "头饰";
               }
               if(_item == MenuState.MenuItem_EARS)
               {
                  return "头部配饰";
               }
               if(_item == MenuState.MenuItem_SKIN_DETAILS || _item == MenuState.MenuItem_SKINDETAIL_BROW || _item == MenuState.MenuItem_SKINDETAIL_CHEEKS || _item == MenuState.MenuItem_SKINDETAIL_EYEBAGS || _item == MenuState.MenuItem_SKINDETAIL_EYESOCKET || _item == MenuState.MenuItem_SKINDETAIL_MOUTH || _item == MenuState.MenuItem_SKINSPECULARITY || _item == MenuState.MenuItem_SKINCOLOR || _item == MenuState.MenuItem_BODYDETAILS || _item == MenuState.MenuItem_SKINDETAIL_BODYSCAR)
               {
                  return "皮肤";
               }
               if(_item == MenuState.MenuItem_TATTOOS)
               {
                  return "纹身";
               }
            }
            else if(_sec == MenuState.MenuSection_BODY)
            {
               if(_item == MenuState.MenuItem_BODYHAIR_ARM || _item == MenuState.MenuItem_BODYHAIR_LEG || _item == MenuState.MenuItem_BODYHAIR_TORSOFRONT || _item == MenuState.MenuItem_BODYHAIR_TORSOBACK)
               {
                  return "体毛";
               }
               if(_item == MenuState.MenuItem_SKIN_DETAILS || _item == MenuState.MenuItem_SKINDETAIL_BROW || _item == MenuState.MenuItem_SKINDETAIL_CHEEKS || _item == MenuState.MenuItem_SKINDETAIL_EYEBAGS || _item == MenuState.MenuItem_SKINDETAIL_EYESOCKET || _item == MenuState.MenuItem_SKINDETAIL_MOUTH || _item == MenuState.MenuItem_SKINSPECULARITY || _item == MenuState.MenuItem_SKINCOLOR || _item == MenuState.MenuItem_BODYDETAILS || _item == MenuState.MenuItem_SKINDETAIL_BODYSCAR)
               {
                  return "皮肤";
               }
               if(_item == MenuState.MenuItem_TATTOOS)
               {
                  return "纹身";
               }
               if(_item == MenuState.MenuItem_WINGS || _item == MenuState.MenuItem_BASE_LAYER || _item == MenuState.MenuItem_TAIL)
               {
                  return "身体配饰";
               }
            }
         }
         return "__none__";
      }
      
      protected function InsertContentFilters(param1:Array, param2:Array) : void
      {
         var _loc8_:Object = null;
         var _loc3_:int = 0;
         var _loc4_:int = 0;
         var _loc5_:int = 0;
         var _loc6_:Object = CommunicationManager.CallGameService("CasGetCatalogFilterData",{"menu_states":param2});
         if(_loc6_)
         {
            _loc3_ = int(_loc6_.mtx);
            _loc4_ = int(_loc6_.unlocks);
            _loc5_ = int(_loc6_.locked);
         }
         var _loc7_:Array = new Array();
         if(_loc3_ > 0)
         {
            _loc7_.push(CASCatalogFilter.CONTENT_FILTER_MTX);
         }
         if(_loc4_ > 0)
         {
            _loc7_.push(CASCatalogFilter.CONTENT_FILTER_UNLOCKS);
         }
         if(_loc5_ > 0)
         {
            _loc7_.push(CASCatalogFilter.CONTENT_FILTER_LOCKED);
         }
         if(CommunicationManager.CallGameService("OptionsGetAreModsInstalled",{"bContentModsOnly":true}))
         {
            _loc7_.push(CASCatalogFilter.CONTENT_FILTER_MODS);
         }
         if(_loc7_.length > 0)
         {
            _loc8_ = {
               "label":Keys.FILTER_PANEL_CONTENT,
               "tags":_loc7_
            };
            param1.push(_loc8_);
         }
      }
      
      protected function InsertPackFilters(param1:Array) : void
      {
         var _loc2_:Array = GameContent.GetPackFilterListWithPackTypes(true,[GameContent.PACKSUBTYPE_KIT_BB,GameContent.PACKSUBTYPE_KIT_FREE_BB]);
         var _loc3_:Object = {
            "label":Keys.FILTER_PANEL_PACKS,
            "tags":_loc2_,
            "cellView":"GUIPackFilterCheckboxButton"
         };
         param1.push(_loc3_);
      }
      
      protected function InsertUGCFilters(param1:Array) : void
      {
         var _loc2_:Array = GameContent.GetAllUGCPackIds();
         if(!_loc2_ || _loc2_.length == 0)
         {
            return;
         }
         var _loc3_:Object = {
            "label":Keys.FILTER_PANEL_UGC,
            "tags":[new MenuItem(Keys.FILTER_UGC_BUNDLES_TAG_NAME.toString(),{
               "packIds":_loc2_,
               "packType":GameContent.PACKTYPE_UGC
            },true,ImageUtils.MAKER_ICON_DEFAULT_IMAGE_32)],
            "cellView":"GUIPackFilterCheckboxButton"
         };
         param1.push(_loc3_);
      }
      
      protected function GetTagMapKey(param1:Object) : String
      {
         if("packId" in param1)
         {
            return "packId" + param1.packId;
         }
         if("packIds" in param1)
         {
            return "packIds" + param1.packIds.toString();
         }
         return param1.toString();
      }
      
      protected function RefreshFilterTags() : void
      {
         var _loc1_:SimInfo = CASStateData.GetCurrentSimInfo(true);
         var _loc2_:Boolean = false;
         if(_loc1_.speciesType != this.mCurrentSpecies)
         {
            this.mFilterTagMgr.ClearAllSavedTags();
            this.mCurrentSpecies = _loc1_.speciesType;
            _loc2_ = true;
         }
         if(Species.IsHorse(_loc1_.speciesType) && _loc1_.age != this.mCurrentAge)
         {
            this.mFilterTagMgr.ClearAllSavedTags();
            this.mCurrentAge = _loc1_.age;
         }
         this.RefreshSelectedOutfit(_loc1_);
         this.RefreshGenderPreference(_loc1_,_loc2_);
         this.RefreshApplyExternalTags();
      }
      
      protected function RefreshSelectedOutfit(param1:SimInfo) : void
      {
         var _loc5_:Object = null;
         var _loc6_:int = 0;
         var _loc7_:int = 0;
         var _loc8_:Array = null;
         var _loc9_:Array = null;
         var _loc10_:String = null;
         var _loc2_:Array = OutfitType.CATEGORIES_DEFAULT;
         if(Species.IsDog(param1.speciesType))
         {
            _loc2_ = OutfitType.CATEGORIES_DOGS;
         }
         else if(Species.IsCat(param1.speciesType))
         {
            _loc2_ = OutfitType.CATEGORIES_CATS;
         }
         else if(Species.IsHorse(param1.speciesType))
         {
            _loc2_ = OutfitType.CATEGORIES_HORSES;
         }
         else if(CASConfiguration.IsConfigured(CASConfiguration.SHOW_CAREER_LOOKS_ONLY))
         {
            _loc2_ = OutfitType.CATEGORIES_CAREER;
         }
         else if(CASConfiguration.IsConfigured(CASConfiguration.SHOW_BATUU_LOOKS_ONLY))
         {
            _loc2_ = OutfitType.CATEGORIES_BATUU;
         }
         else if(SimAgeTypes.IsToddlerOrYounger(param1.age))
         {
            _loc2_ = OutfitType.CATEGORIES_TODDLERS;
         }
         else if(CASConfiguration.IsConfigured(CASConfiguration.SHOW_SMALL_BUSINESS_LOOKS_ONLY))
         {
            _loc2_ = OutfitType.CATEGORIES_SMALL_BUSINESS;
         }
         var _loc3_:Boolean = false;
         if(_loc2_ != this.mOutfitCategories)
         {
            this.mOutfitCategories = _loc2_;
            this.mOutfitTypeTags = {};
            _loc3_ = true;
            for each(_loc5_ in _loc2_)
            {
               _loc6_ = _loc5_.type as int;
               _loc7_ = CommunicationManager.CallGameService("GetOutfitAppropriateTag",_loc6_) as int;
               if(_loc7_ != 0)
               {
                  this.mOutfitTypeTags[_loc6_] = new MenuItem(_loc5_.tag_name,_loc7_);
               }
            }
         }
         var _loc4_:int = CommunicationManager.CallUIService("CasGetCurrentOutfitType") as int;
         if(_loc4_ != this.mCurrentOutfitType || _loc3_)
         {
            this.mCurrentOutfitType = _loc4_;
            _loc8_ = new Array();
            _loc9_ = new Array();
            for(_loc10_ in this.mOutfitTypeTags)
            {
               _loc6_ = parseInt(_loc10_);
               _loc8_.push(this.mOutfitTypeTags[_loc10_]);
               if(Species.IsHorse(param1.speciesType))
               {
                  _loc9_.push(_loc6_ == _loc4_);
               }
               else
               {
                  _loc9_.push(_loc6_ != OutfitType.EVERYDAY && _loc6_ == _loc4_);
               }
            }
            this.mFilterTagMgr.SetTagsForAllCategories(_loc8_,_loc9_);
            if(_loc4_ == OutfitType.EVERYDAY && OutfitType.EVERYDAY in this.mOutfitTypeTags)
            {
               this.mFilterTagMgr.SetTagSelected(this.mOutfitTypeTags[OutfitType.EVERYDAY],true,MenuState.CLOTHING_LOOKS);
            }
         }
      }
      
      protected function RefreshApplyExternalTags() : void
      {
         var _loc3_:int = 0;
         var _loc4_:MenuItem = null;
         if(!this.mApplyExternalFilters)
         {
            return;
         }
         var _loc1_:Array = new Array();
         var _loc2_:Array = new Array();
         if(this.mApplyExternalFilters.hasOwnProperty("packId"))
         {
            _loc3_ = int(this.mApplyExternalFilters["packId"]);
            _loc4_ = GameContent.GetPackFilterMenuItemForPackId(_loc3_,true);
            if(_loc4_)
            {
               _loc1_.push(_loc4_);
               _loc2_.push(true);
               this.mFilterTagMgr.SetTagsForAllCategories(_loc1_,_loc2_);
            }
         }
         if(!this.mApplyExternalFilters["repeat"])
         {
            this.mApplyExternalFilters = null;
         }
      }
      
      protected function RefreshGenderPreference(param1:SimInfo, param2:Boolean = false) : void
      {
         var _loc7_:String = null;
         var _loc8_:Object = null;
         var _loc3_:int = CommunicationManager.CallGameService("GetSimClothingGenderPreference") as int;
         if(this.mClothingGenderPreference == _loc3_ && !param2)
         {
            return;
         }
         this.mClothingGenderPreference = _loc3_;
         var _loc4_:Array = new Array();
         var _loc5_:Array = new Array();
         var _loc6_:Boolean = Species.IsHuman(param1.speciesType) && !CASConfiguration.IsFashionMode;
         for(_loc7_ in this.mGenderTypeTags)
         {
            _loc4_.push(this.mGenderTypeTags[_loc7_]);
            _loc5_.push(_loc6_ && parseInt(_loc7_) == _loc3_);
         }
         this.mFilterTagMgr.SetTagsForAllCategories(_loc4_,_loc5_);
         for(_loc7_ in this.mGenderTypeTags)
         {
            _loc8_ = this.mGenderTypeTags[_loc7_];
            this.mFilterTagMgr.SetTagSelected(_loc8_,_loc6_ && parseInt(_loc7_) == param1.gender,MenuState.CLOTHING_HAIR);
            this.mFilterTagMgr.SetTagSelected(_loc8_,false,MenuState.CLOTHING_FACE_FACIAL_HAIR);
            this.mFilterTagMgr.SetTagSelected(_loc8_,false,MenuState.CLOTHING_BODY_TATTOOS);
            this.mFilterTagMgr.SetTagSelected(_loc8_,false,MenuState.CLOTHING_BODY_MEDICAL);
         }
      }
      
      protected function OnFilterBindRemovedFromStage(param1:Object = null) : void
      {
         if(this.mbBoundToSim)
         {
            CommunicationManager.CallGameService("UnbindDisplayObject",{"displayObject":this.mFilterPanel3dBindLayer});
            this.mbBoundToSim = false;
         }
      }
      
      protected function HandleStageResized(param1:Object) : void
      {
         var _loc2_:Number = Number(param1.width);
         var _loc3_:Number = Number(param1.height);
         if(this.mcFilterPanel.IsVisibleOrAnimatingIn)
         {
            this.ToggleFilterPanel();
            this.mcFilterPanel.MaximumY = LayoutAPI.StageHeight - CASFilterPaneTunables.PANEL_SCREEN_OFFSET_BOTTOM_STAGE;
            this.mcFilterPanel.height = this.mPanelHeight;
         }
      }
      
      protected function HandlePlannedOutfitTypeChanged(param1:Object) : void
      {
         this.Refresh(this.mCurrState,true);
      }
      
      protected function HandleClothingGenderPreferenceChanged(param1:Object) : void
      {
         this.RefreshGenderPreference(CASStateData.GetCurrentSimInfo(true),true);
      }
      
      protected function OnCloseFilterPanel(param1:Event) : void
      {
         if(this.mcFilterPanel.visible)
         {
            this.ToggleFilterPanel();
         }
      }
      
      protected function OnFilterSelectionChange(param1:FilterEvent) : void
      {
         var _loc2_:MenuItem = param1.data as MenuItem;
         var _ds:String = _loc2_ == null ? "" : _loc2_.data;
         if(!param1.selected && this.mCasTagMap != null && this.mCasTagMap[_ds] != null)
         {
            var _cf:Object = this.mCasTagMap[_ds];
            this.mFilterTagMgr.SetTagSelected(param1.data,false);
            var _bi:int = this.mFilterBubbleDataFeed.GetItemIndexByFieldName("data",_ds);
            if(_bi != -1)
            {
               this.mFilterBubbleDataFeed.RemoveItemAt(_bi);
            }
            if(this.mCasDrill != null)
            {
               this.mCasDrill = {"key":_cf.key,"path":_cf.path};
               this.mbFilterPanelDirty = false;
               this.RefreshFilterPanel(this.mCurrState);
            }
            else
            {
               this.mbFilterPanelDirty = true;
            }
            return;
         }
         if(_ds == "CASBACK")
         {
            var _cp:String = this.mCasDrill == null ? "" : this.mCasDrill.path;
            var _sl:int = _cp.lastIndexOf("/");
            this.mCasDrill = _sl < 0 ? null : {"key":this.mCasDrill.key,"path":_cp.substring(0,_sl)};
            this.mbFilterPanelDirty = false;
            this.RefreshFilterPanel(this.mCurrState);
            return;
         }
         if(_ds.indexOf("CASDRILL|") == 0)
         {
            var _dp:Array = _ds.split("|");
            this.mCasDrill = {"key":_dp[1],"path":_dp[2]};
            this.mbFilterPanelDirty = false;
            this.RefreshFilterPanel(this.mCurrState);
            return;
         }
         var _loc3_:FilterBubbleDataFeed = this.mFilterBubbleDataFeed;
         this.mFilterTagMgr.SetTagSelected(param1.data,param1.selected);
         var _loc4_:int = _loc3_.GetItemIndexByFieldName("data",_loc2_.data);
         if(param1.selected)
         {
            if(_loc4_ == -1)
            {
               _loc3_.AddItem(_loc2_);
            }
         }
         else if(_loc4_ != -1)
         {
            _loc3_.RemoveItemAt(_loc4_);
         }
         this.SendFilterChangedTelemetry();
         dispatchEvent(new GenericEvent(GenericEvent.CHANGE));
      }
      
      protected function OnFilterSelectionClearAll(param1:FilterEvent) : void
      {
         this.ClearSelections();
      }
      
      protected function OnFilterBubbleSelectionChange(param1:FilterEvent) : void
      {
         var _loc4_:int = 0;
         var _loc5_:int = 0;
         var _loc6_:SelectableArrayDataFeed = null;
         var _loc7_:int = 0;
         if(param1.selected)
         {
            return;
         }
         this.mFilterTagMgr.SetTagSelected(param1.data,false);
         var _loc2_:MenuItem = param1.data as MenuItem;
         var _loc3_:int = this.mFilterBubbleDataFeed.GetItemIndexByFieldName("data",_loc2_.data);
         if(_loc3_ != -1)
         {
            _loc4_ = 0;
            _loc5_ = this.mcFilterPanel.NumFilterGroups;
            while(_loc4_ < _loc5_)
            {
               _loc6_ = this.mcFilterPanel.GetFilterGroupByIndex(_loc4_).DataFeed;
               _loc7_ = _loc6_.GetItemIndexByFieldName("data",_loc2_.data);
               if(_loc7_ != -1)
               {
                  _loc6_.SetSelectionState(_loc7_,false);
                  break;
               }
               _loc4_++;
            }
            this.mFilterBubbleDataFeed.RemoveItemAt(_loc3_);
         }
         this.SendFilterChangedTelemetry();
         dispatchEvent(new GenericEvent(GenericEvent.CHANGE));
      }
      
      protected function OnToggleFiltersPanel(param1:Event) : void
      {
         this.ToggleFilterPanel();
      }
      
      protected function HandleAlignToContextMenu(param1:Object) : void
      {
         if(this.mbBindFilterPanelToSim)
         {
            this.mViewXOffset = param1["view_x_offset"] as Number;
            this.mScreenXOffset = (param1["screen_x_offset"] as Number) - this.mcFilterPanel.width + CASFilterPaneTunables.FILTER_PANEL_OFFSET_X;
            this.mScreenXMax = param1["screen_x_max"] as Number;
         }
      }
      
      protected function HandleSetFilterTagstoAllCategories(param1:Object) : void
      {
         this.mApplyExternalFilters = param1;
         if(!param1["applyOnRefresh"])
         {
            this.RefreshApplyExternalTags();
         }
      }
      
      protected function SendFilterChangedTelemetry() : void
      {
         var _loc7_:* = undefined;
         var _loc1_:String = "";
         var _loc2_:String = "";
         var _loc3_:Array = this.mFilterTagMgr.GetSelectedTags();
         var _loc4_:int = 0;
         var _loc5_:int = int(_loc3_.length);
         while(_loc4_ < _loc5_)
         {
            if(!("packType" in _loc3_[_loc4_].data && _loc3_[_loc4_].data.packType == GameContent.PACKTYPE_UGC))
            {
               if(_loc3_[_loc4_].data is int)
               {
                  if(_loc1_ != "")
                  {
                     _loc1_ += "_";
                  }
                  _loc1_ += _loc3_[_loc4_].data.toString();
               }
               else if("packId" in _loc3_[_loc4_].data)
               {
                  if(_loc2_ != "")
                  {
                     _loc2_ += "_";
                  }
                  _loc2_ += _loc3_[_loc4_].data.packId.toString();
               }
               else if("packIds" in _loc3_[_loc4_].data)
               {
                  for each(_loc7_ in _loc3_[_loc4_].data.packIds)
                  {
                     if(_loc2_ != "")
                     {
                        _loc2_ += "_";
                     }
                     _loc2_ += _loc7_.toString();
                  }
               }
            }
            _loc4_++;
         }
         var _loc6_:Array = new Array();
         _loc6_.push(new TelemetryAttribute("fltr",_loc1_));
         _loc6_.push(new TelemetryAttribute("pack",_loc2_));
         _loc6_.push(new TelemetryAttribute("ctlg",this.mFilterTagMgr.GetTagCategory()));
         TelemetryManager.DispatchTelemetryEvent("GAME","CASS","FLTR",_loc6_);
      }
      
      public function ResetBaseLayersFashionChoiceToDefault() : void
      {
         var _loc1_:SimInfo = null;
         var _loc4_:String = null;
         var _loc5_:Object = null;
         var _loc6_:Boolean = false;
         _loc1_ = CASStateData.GetCurrentSimInfo(true);
         var _loc2_:Boolean = Species.IsHuman(_loc1_.speciesType) && !CASConfiguration.IsFashionMode;
         var _loc3_:int = CommunicationManager.CallGameService("GetSimClothingGenderPreference") as int;
         for(_loc4_ in this.mGenderTypeTags)
         {
            _loc5_ = this.mGenderTypeTags[_loc4_];
            _loc6_ = _loc2_ && parseInt(_loc4_) == _loc3_;
            this.mFilterTagMgr.SetTagSelected(_loc5_,_loc6_,MenuState.CLOTHING_ACCESSORIES_BASE_LAYER);
         }
         this.RefreshFilterBubble(MenuState.CLOTHING_ACCESSORIES_BASE_LAYER);
         this.mbFilterPanelDirty = true;
         if(this.mcFilterPanel.visible && mbInitialized)
         {
            this.RefreshFilterPanel(MenuState.CLOTHING_ACCESSORIES_BASE_LAYER);
            this.mbFilterPanelDirty = false;
         }
      }
   }
}

