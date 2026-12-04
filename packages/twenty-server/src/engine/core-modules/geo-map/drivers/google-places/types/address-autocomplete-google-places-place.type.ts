import { type AddressAutocompleteGooglePlacesAddressComponent } from 'src/engine/core-modules/geo-map/drivers/google-places/types/address-autocomplete-google-places-address-component.type';
import { type AddressAutocompleteGooglePlacesLocation } from 'src/engine/core-modules/geo-map/drivers/google-places/types/address-autocomplete-google-places-location.type';

export type AddressAutocompleteGooglePlacesPlace = {
  addressComponents?: AddressAutocompleteGooglePlacesAddressComponent[];
  location?: AddressAutocompleteGooglePlacesLocation;
};
