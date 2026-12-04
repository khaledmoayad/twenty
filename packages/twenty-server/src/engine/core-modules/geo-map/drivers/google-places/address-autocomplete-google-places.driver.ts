import { Logger } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { isAxiosError, type AxiosInstance } from 'axios';
import { isDefined } from 'twenty-shared/utils';

import { sanitizeAddressAutocompleteGooglePlacesAddressDetails } from 'src/engine/core-modules/geo-map/drivers/google-places/utils/sanitize-address-autocomplete-google-places-address-details.util';
import { sanitizeAddressAutocompleteGooglePlacesSuggestions } from 'src/engine/core-modules/geo-map/drivers/google-places/utils/sanitize-address-autocomplete-google-places-suggestions.util';
import {
  type AddressAutocompleteDetailsInput,
  type AddressAutocompleteDriver,
  type AddressAutocompleteSuggestionsInput,
} from 'src/engine/core-modules/geo-map/drivers/types/address-autocomplete-driver.type';
import { type AddressAutocompleteGooglePlacesPlace } from 'src/engine/core-modules/geo-map/drivers/google-places/types/address-autocomplete-google-places-place.type';
import { type AddressAutocompleteGooglePlacesSuggestion } from 'src/engine/core-modules/geo-map/drivers/google-places/types/address-autocomplete-google-places-suggestion.type';
import { type GeoMapAddressFields } from 'src/engine/core-modules/geo-map/types/geo-map-address-fields.type';
import { type GeoMapAutocompleteSanitizedResult } from 'src/engine/core-modules/geo-map/types/geo-map-autocomplete-sanitized-result.type';

const ADDRESS_AUTOCOMPLETE_GOOGLE_PLACES_API_URL =
  'https://places.googleapis.com/v1';

const ADDRESS_AUTOCOMPLETE_GOOGLE_PLACES_SUGGESTIONS_FIELD_MASK =
  'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text';

const ADDRESS_AUTOCOMPLETE_GOOGLE_PLACES_DETAILS_FIELD_MASK =
  'addressComponents,location';

type AddressAutocompleteGooglePlacesAutocompleteRequest = {
  input: string;
  sessionToken?: string;
  includedRegionCodes?: string[];
  includedPrimaryTypes?: string[];
};

type AddressAutocompleteGooglePlacesErrorResponse = {
  error?: {
    message?: string;
    status?: string;
  };
};

export class AddressAutocompleteGooglePlacesDriver implements AddressAutocompleteDriver {
  private readonly logger = new Logger(
    AddressAutocompleteGooglePlacesDriver.name,
  );

  constructor(
    private readonly apiKey: string,
    private readonly httpClient: AxiosInstance,
  ) {}

  async getSuggestions({
    query,
    sessionToken,
    country,
    isCityOnly,
  }: AddressAutocompleteSuggestionsInput): Promise<
    GeoMapAutocompleteSanitizedResult[]
  > {
    const request: AddressAutocompleteGooglePlacesAutocompleteRequest = {
      input: query,
    };

    if (isNonEmptyString(sessionToken)) {
      request.sessionToken = sessionToken;
    }

    if (isNonEmptyString(country)) {
      request.includedRegionCodes = [country.toLowerCase()];
    }

    if (isCityOnly) {
      request.includedPrimaryTypes = ['(cities)'];
    }

    try {
      const result = await this.httpClient.post<{
        suggestions?: AddressAutocompleteGooglePlacesSuggestion[];
      }>(
        `${ADDRESS_AUTOCOMPLETE_GOOGLE_PLACES_API_URL}/places:autocomplete`,
        request,
        {
          headers: this.buildHeaders(
            ADDRESS_AUTOCOMPLETE_GOOGLE_PLACES_SUGGESTIONS_FIELD_MASK,
          ),
        },
      );

      return sanitizeAddressAutocompleteGooglePlacesSuggestions(
        result.data?.suggestions ?? [],
      );
    } catch (error) {
      this.logApiError('autocomplete', error);

      return [];
    }
  }

  async getAddressDetails({
    placeId,
    sessionToken,
  }: AddressAutocompleteDetailsInput): Promise<GeoMapAddressFields> {
    const searchParams = new URLSearchParams();

    if (isNonEmptyString(sessionToken)) {
      searchParams.set('sessionToken', sessionToken);
    }

    const searchParamsString = searchParams.toString();
    const url = `${ADDRESS_AUTOCOMPLETE_GOOGLE_PLACES_API_URL}/places/${encodeURIComponent(placeId)}${isNonEmptyString(searchParamsString) ? `?${searchParamsString}` : ''}`;

    try {
      const result =
        await this.httpClient.get<AddressAutocompleteGooglePlacesPlace>(url, {
          headers: this.buildHeaders(
            ADDRESS_AUTOCOMPLETE_GOOGLE_PLACES_DETAILS_FIELD_MASK,
          ),
        });

      return sanitizeAddressAutocompleteGooglePlacesAddressDetails({
        addressComponents: result.data?.addressComponents,
        location: result.data?.location,
      });
    } catch (error) {
      this.logApiError('place details', error);

      return {};
    }
  }

  private buildHeaders(fieldMask: string): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': this.apiKey,
      'X-Goog-FieldMask': fieldMask,
    };
  }

  private logApiError(operation: string, error: unknown): void {
    if (isAxiosError<AddressAutocompleteGooglePlacesErrorResponse>(error)) {
      const apiError = error.response?.data?.error;
      const httpStatus = error.response?.status;
      const status = apiError?.status ?? error.code;
      const message = apiError?.message ?? error.message;

      this.logger.error(
        `Google Places ${operation} request failed` +
          `${isDefined(httpStatus) ? ` (HTTP ${httpStatus})` : ''}` +
          `${isNonEmptyString(status) ? `: ${status}` : ''}` +
          `${isNonEmptyString(message) ? ` - ${message}` : ''}`,
      );

      return;
    }

    this.logger.error(
      `Google Places ${operation} request failed`,
      error instanceof Error ? error.stack : undefined,
    );
  }
}
